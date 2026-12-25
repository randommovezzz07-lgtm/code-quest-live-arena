CREATE TYPE public.app_role AS ENUM ('owner', 'admin');
CREATE TYPE public.quiz_language AS ENUM ('sql', 'python', 'c', 'java');
CREATE TYPE public.quiz_deck AS ENUM ('output', 'bug', 'detective', 'reverse');
CREATE TYPE public.quiz_difficulty AS ENUM ('easy', 'moderate', 'hard');
CREATE TYPE public.room_status AS ENUM ('lobby', 'live', 'paused', 'finished');

-- Roles -------------------------------------------------------------------
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read their own roles" ON public.user_roles
  FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

INSERT INTO public.user_roles (user_id, role) VALUES
  ('4e43488c-2dc6-407a-812b-432559e9981b', 'owner'),
  ('4e43488c-2dc6-407a-812b-432559e9981b', 'admin');

CREATE TABLE public.admin_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  invited_by uuid NOT NULL,
  user_id uuid,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX admin_invitations_email_key ON public.admin_invitations (lower(email));
GRANT SELECT ON public.admin_invitations TO authenticated;
GRANT ALL ON public.admin_invitations TO service_role;
ALTER TABLE public.admin_invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "The owner reads invitations" ON public.admin_invitations
  FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'owner')));

-- Question bank (answers never leave the server) ---------------------------
CREATE TABLE public.questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  language public.quiz_language NOT NULL,
  deck public.quiz_deck NOT NULL,
  difficulty public.quiz_difficulty NOT NULL,
  prompt text NOT NULL,
  code text NOT NULL,
  options text[] NOT NULL CHECK (array_length(options, 1) = 4),
  correct_option smallint NOT NULL CHECK (correct_option BETWEEN 0 AND 3),
  options_are_code boolean NOT NULL DEFAULT false,
  hint text NOT NULL,
  explanation text NOT NULL
);
CREATE INDEX questions_pick_idx ON public.questions (language, deck, difficulty);
GRANT ALL ON public.questions TO service_role;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;

-- Rooms --------------------------------------------------------------------
CREATE TABLE public.rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id uuid NOT NULL,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9]{6}$'),
  status public.room_status NOT NULL DEFAULT 'lobby',
  max_players integer NOT NULL DEFAULT 50 CHECK (max_players BETWEEN 2 AND 200),
  allow_late_join boolean NOT NULL DEFAULT true,
  started_at timestamptz,
  paused_at timestamptz,
  paused_ms bigint NOT NULL DEFAULT 0,
  skipped_ms bigint NOT NULL DEFAULT 0,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX rooms_host_idx ON public.rooms (host_id, created_at DESC);
GRANT SELECT, DELETE ON public.rooms TO authenticated;
GRANT ALL ON public.rooms TO service_role;
ALTER TABLE public.rooms ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read their own rooms" ON public.rooms
  FOR SELECT TO authenticated
  USING (host_id = (select auth.uid()) AND (select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins delete their own rooms" ON public.rooms
  FOR DELETE TO authenticated
  USING (host_id = (select auth.uid()) AND (select public.has_role((select auth.uid()), 'admin')));

CREATE TABLE public.room_questions (
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  language public.quiz_language NOT NULL,
  position smallint NOT NULL CHECK (position BETWEEN 0 AND 27),
  question_id uuid NOT NULL REFERENCES public.questions(id),
  PRIMARY KEY (room_id, language, position)
);
CREATE INDEX room_questions_question_idx ON public.room_questions (question_id);
GRANT ALL ON public.room_questions TO service_role;
ALTER TABLE public.room_questions ENABLE ROW LEVEL SECURITY;

-- Players ------------------------------------------------------------------
CREATE TABLE public.players (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 24),
  language public.quiz_language NOT NULL,
  score integer NOT NULL DEFAULT 0,
  correct_count smallint NOT NULL DEFAULT 0,
  answered_count smallint NOT NULL DEFAULT 0,
  streak smallint NOT NULL DEFAULT 0,
  best_streak smallint NOT NULL DEFAULT 0,
  last_correct_position smallint,
  total_response_ms integer NOT NULL DEFAULT 0,
  removed_at timestamptz,
  joined_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX players_room_idx ON public.players (room_id);
CREATE UNIQUE INDEX players_name_key ON public.players (room_id, lower(name)) WHERE removed_at IS NULL;
GRANT ALL ON public.players TO service_role;
ALTER TABLE public.players ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.player_sessions (
  player_id uuid PRIMARY KEY REFERENCES public.players(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.player_sessions TO service_role;
ALTER TABLE public.player_sessions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.answers (
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position BETWEEN 0 AND 27),
  question_id uuid NOT NULL REFERENCES public.questions(id),
  choice smallint NOT NULL CHECK (choice BETWEEN 0 AND 3),
  is_correct boolean NOT NULL,
  points integer NOT NULL,
  response_ms integer NOT NULL,
  answered_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, position)
);
CREATE INDEX answers_question_idx ON public.answers (question_id);
GRANT ALL ON public.answers TO service_role;
ALTER TABLE public.answers ENABLE ROW LEVEL SECURITY;

-- One Joker per deck is enforced by the primary key.
CREATE TABLE public.jokers (
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  deck public.quiz_deck NOT NULL,
  position smallint NOT NULL,
  removed_options smallint[] NOT NULL,
  used_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, deck)
);
GRANT ALL ON public.jokers TO service_role;
ALTER TABLE public.jokers ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.player_achievements (
  player_id uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  key text NOT NULL,
  position smallint NOT NULL,
  earned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (player_id, key)
);
GRANT ALL ON public.player_achievements TO service_role;
ALTER TABLE public.player_achievements ENABLE ROW LEVEL SECURITY;

-- Game functions, callable by the app server only ----------------------------
CREATE FUNCTION public.join_room(p_code text, p_name text, p_language public.quiz_language, p_token_hash text)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE r public.rooms; v_player uuid; v_count integer;
BEGIN
  SELECT * INTO r FROM public.rooms WHERE code = p_code FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ROOM_NOT_FOUND'; END IF;
  IF r.status = 'finished' THEN RAISE EXCEPTION 'ROOM_FINISHED'; END IF;
  IF r.status <> 'lobby' AND NOT r.allow_late_join THEN RAISE EXCEPTION 'ROOM_STARTED'; END IF;
  SELECT count(*) INTO v_count FROM public.players WHERE room_id = r.id AND removed_at IS NULL;
  IF v_count >= r.max_players THEN RAISE EXCEPTION 'ROOM_FULL'; END IF;
  BEGIN
    INSERT INTO public.players (room_id, name, language) VALUES (r.id, p_name, p_language) RETURNING id INTO v_player;
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'NAME_TAKEN';
  END;
  INSERT INTO public.player_sessions (player_id, token_hash) VALUES (v_player, p_token_hash);
  RETURN v_player;
END $$;

CREATE FUNCTION public.start_room(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE r public.rooms; v_dealt integer;
BEGIN
  SELECT * INTO r FROM public.rooms WHERE id = p_room_id FOR UPDATE;
  IF r.status IS DISTINCT FROM 'lobby' THEN RAISE EXCEPTION 'ALREADY_STARTED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.players WHERE room_id = p_room_id AND removed_at IS NULL) THEN
    RAISE EXCEPTION 'NO_PLAYERS';
  END IF;
  -- Every deck runs easy x3, moderate x2, hard x2, so all languages meet the same difficulty together.
  INSERT INTO public.room_questions (room_id, language, position, question_id)
  SELECT p_room_id, q.language,
    (CASE q.deck WHEN 'output' THEN 0 WHEN 'bug' THEN 7 WHEN 'detective' THEN 14 ELSE 21 END)
      + (CASE q.difficulty WHEN 'easy' THEN 0 WHEN 'moderate' THEN 3 ELSE 5 END) + q.rn - 1,
    q.id
  FROM (
    SELECT id, language, deck, difficulty,
      row_number() OVER (PARTITION BY language, deck, difficulty ORDER BY random()) AS rn
    FROM public.questions
  ) q
  WHERE q.rn <= CASE q.difficulty WHEN 'easy' THEN 3 ELSE 2 END;
  GET DIAGNOSTICS v_dealt = ROW_COUNT;
  IF v_dealt <> 112 THEN RAISE EXCEPTION 'NOT_ENOUGH_QUESTIONS'; END IF;
  UPDATE public.rooms SET status = 'live', started_at = now() WHERE id = p_room_id;
END $$;

CREATE FUNCTION public.control_room(p_room_id uuid, p_action text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF p_action = 'pause' THEN
    UPDATE public.rooms SET status = 'paused', paused_at = now() WHERE id = p_room_id AND status = 'live';
  ELSIF p_action = 'resume' THEN
    UPDATE public.rooms SET status = 'live', paused_at = NULL,
      paused_ms = paused_ms + (extract(epoch FROM (now() - paused_at)) * 1000)::bigint
    WHERE id = p_room_id AND status = 'paused';
  ELSIF p_action = 'finish' THEN
    UPDATE public.rooms SET status = 'finished', finished_at = now() WHERE id = p_room_id AND status IN ('live', 'paused');
  ELSE RAISE EXCEPTION 'UNKNOWN_ACTION';
  END IF;
  RETURN FOUND;
END $$;

-- Moves the shared clock forward. The expected value stops a double click skipping twice.
CREATE FUNCTION public.skip_room(p_room_id uuid, p_ms bigint, p_expected_skipped bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  UPDATE public.rooms SET skipped_ms = skipped_ms + p_ms
  WHERE id = p_room_id AND status = 'live' AND skipped_ms = p_expected_skipped;
  RETURN FOUND;
END $$;

CREATE FUNCTION public.player_snapshot(p_token_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE v_id uuid; v_seen timestamptz; v jsonb;
BEGIN
  SELECT player_id, last_seen_at INTO v_id, v_seen FROM public.player_sessions WHERE token_hash = p_token_hash;
  IF NOT FOUND THEN RETURN NULL; END IF;
  IF v_seen < now() - interval '5 seconds' THEN
    UPDATE public.player_sessions SET last_seen_at = now() WHERE player_id = v_id;
  END IF;
  SELECT jsonb_build_object(
    'now_ms', (extract(epoch FROM clock_timestamp()) * 1000)::bigint,
    'player', to_jsonb(p),
    'room', to_jsonb(r) || jsonb_build_object(
      'started_ms', (extract(epoch FROM r.started_at) * 1000)::bigint,
      'paused_at_ms', (extract(epoch FROM r.paused_at) * 1000)::bigint),
    'answers', coalesce((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.position) FROM public.answers a WHERE a.player_id = p.id), '[]'::jsonb),
    'answered_decks', coalesce((SELECT jsonb_agg(jsonb_build_object('position', a.position, 'difficulty', q.difficulty) ORDER BY a.position)
       FROM public.answers a JOIN public.questions q ON q.id = a.question_id WHERE a.player_id = p.id), '[]'::jsonb),
    'jokers', coalesce((SELECT jsonb_agg(to_jsonb(j)) FROM public.jokers j WHERE j.player_id = p.id), '[]'::jsonb),
    'achievements', coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.earned_at) FROM public.player_achievements x WHERE x.player_id = p.id), '[]'::jsonb)
  ) INTO v
  FROM public.players p JOIN public.rooms r ON r.id = p.room_id WHERE p.id = v_id;
  RETURN v;
END $$;

CREATE FUNCTION public.commit_answer(
  p_player_id uuid, p_position smallint, p_question_id uuid, p_choice smallint, p_correct boolean,
  p_points integer, p_response_ms integer, p_streak smallint, p_achievements text[])
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE v_room uuid; v_removed timestamptz; v_status public.room_status;
BEGIN
  SELECT room_id, removed_at INTO v_room, v_removed FROM public.players WHERE id = p_player_id FOR UPDATE;
  IF NOT FOUND OR v_removed IS NOT NULL THEN RETURN false; END IF;
  SELECT status INTO v_status FROM public.rooms WHERE id = v_room;
  IF v_status <> 'live' THEN RETURN false; END IF;
  INSERT INTO public.answers (player_id, position, question_id, choice, is_correct, points, response_ms)
  VALUES (p_player_id, p_position, p_question_id, p_choice, p_correct, p_points, p_response_ms)
  ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;
  UPDATE public.players SET
    score = score + p_points,
    correct_count = correct_count + p_correct::int,
    answered_count = answered_count + 1,
    streak = p_streak,
    best_streak = greatest(best_streak, p_streak),
    last_correct_position = CASE WHEN p_correct THEN p_position ELSE last_correct_position END,
    total_response_ms = total_response_ms + p_response_ms
  WHERE id = p_player_id;
  INSERT INTO public.player_achievements (player_id, key, position)
  SELECT p_player_id, k, p_position FROM unnest(p_achievements) k ON CONFLICT DO NOTHING;
  RETURN true;
END $$;

-- p_hide_from leaves out answers from that position on, so a live question is not given away.
CREATE FUNCTION public.room_standings(p_room_id uuid, p_hide_from integer, p_current integer)
RETURNS TABLE (
  player_id uuid, name text, language public.quiz_language, score integer, correct_count integer,
  answered_count integer, best_streak integer, response_ms integer, achievement_count integer,
  answered_current boolean, last_seen_at timestamptz, joined_at timestamptz, rank integer
) LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT s.*, (row_number() OVER (ORDER BY s.score DESC, s.correct_count DESC, s.response_ms ASC, s.joined_at ASC, s.id))::integer
  FROM (
    SELECT p.id, p.name, p.language,
      coalesce(sum(a.points) FILTER (WHERE a.position < p_hide_from), 0)::integer AS score,
      (count(*) FILTER (WHERE a.is_correct AND a.position < p_hide_from))::integer AS correct_count,
      (count(a.position))::integer AS answered_count,
      p.best_streak::integer,
      coalesce(sum(a.response_ms) FILTER (WHERE a.position < p_hide_from), 0)::integer AS response_ms,
      (SELECT count(*)::integer FROM public.player_achievements x WHERE x.player_id = p.id AND x.position < p_hide_from),
      coalesce(bool_or(a.position = p_current), false),
      ps.last_seen_at, p.joined_at
    FROM public.players p
    JOIN public.player_sessions ps ON ps.player_id = p.id
    LEFT JOIN public.answers a ON a.player_id = p.id
    WHERE p.room_id = p_room_id AND p.removed_at IS NULL
    GROUP BY p.id, ps.last_seen_at
  ) s
  ORDER BY 13
$$;

DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.join_room(text, text, public.quiz_language, text)', 'public.start_room(uuid)',
    'public.control_room(uuid, text)', 'public.skip_room(uuid, bigint, bigint)',
    'public.player_snapshot(text)', 'public.room_standings(uuid, integer, integer)',
    'public.commit_answer(uuid, smallint, uuid, smallint, boolean, integer, integer, smallint, text[])'
  ] LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM public, anon, authenticated', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', f);
  END LOOP;
END $$;

-- Live updates: a data-free ring on the room's private topic ------------------
CREATE FUNCTION public.ring_room()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_room uuid;
BEGIN
  IF TG_TABLE_NAME = 'rooms' THEN v_room := coalesce(NEW.id, OLD.id);
  ELSE v_room := coalesce(NEW.room_id, OLD.room_id);
  END IF;
  PERFORM realtime.send('{}'::jsonb, 'changed', 'room:' || v_room::text, true);
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION public.ring_room() FROM public, anon, authenticated;
CREATE TRIGGER ring_on_room AFTER UPDATE OR DELETE ON public.rooms FOR EACH ROW EXECUTE FUNCTION public.ring_room();
CREATE TRIGGER ring_on_player AFTER INSERT OR UPDATE ON public.players FOR EACH ROW EXECUTE FUNCTION public.ring_room();

-- Players have no account. The topic holds the room's unguessable id and the message holds no data.
CREATE POLICY "Listen for room changes" ON realtime.messages
  FOR SELECT TO anon, authenticated
  USING (extension = 'broadcast' AND realtime.topic() LIKE 'room:%');

INSERT INTO public.questions (language, deck, difficulty, prompt, code, options, correct_option, options_are_code, hint, explanation) VALUES
('sql', 'output', 'easy', 'What does this query return?', '-- scores(name, pts): (''Ana'', 40), (''Bo'', 70), (''Cy'', 55)
SELECT name FROM scores
WHERE pts > 50 ORDER BY pts;', ARRAY['Cy, Bo', 'Bo, Cy', 'Ana, Cy, Bo', 'Bo'], 0, true, 'ORDER BY sorts from small to large unless told otherwise.', 'Cy (55) and Bo (70) pass the filter, and the default sort is ascending.'),
('sql', 'output', 'easy', 'What does this query return?', '-- items(id, price): (1, 10), (2, NULL), (3, 30)
SELECT COUNT(*) FROM items;', ARRAY['3', '2', '40', 'NULL'], 0, true, 'The star counts rows, not values.', 'COUNT(*) counts every row, including the one with a NULL price.'),
('sql', 'output', 'easy', 'What does this query return?', '-- items(price): (15), (40), (25)
SELECT MAX(price) - MIN(price)
FROM items;', ARRAY['25', '40', '15', '80'], 0, true, 'Two aggregates, one subtraction.', 'The largest price is 40 and the smallest is 15, so the result is 25.'),
('sql', 'output', 'moderate', 'What does this query return?', '-- items(id, price): (1, 10), (2, NULL), (3, 30)
SELECT COUNT(price) FROM items;', ARRAY['2', '3', '1', 'NULL'], 0, true, 'Counting a column is not the same as counting rows.', 'COUNT(column) skips NULLs, so only 10 and 30 are counted.'),
('sql', 'output', 'moderate', 'What does this query return?', '-- emp(name, dept): (''Ana'', ''IT''), (''Bo'', ''HR''), (''Cy'', ''IT'')
SELECT dept, COUNT(*) FROM emp
GROUP BY dept HAVING COUNT(*) > 1;', ARRAY['IT 2', 'IT 2, HR 1', 'HR 1', 'IT 1'], 0, true, 'HAVING filters the groups after they are counted.', 'IT has two people and HR has one. Only groups above one survive HAVING.'),
('sql', 'output', 'moderate', 'How many rows does the join produce?', '-- users(id, name): (1, ''Ana''), (2, ''Bo'')
-- orders(id, user_id): (10, 1), (11, 1)
SELECT COUNT(*) FROM users u
LEFT JOIN orders o ON o.user_id = u.id;', ARRAY['3', '2', '4', '1'], 0, true, 'A LEFT JOIN never loses a row from the left table.', 'Ana matches two orders, and Bo is kept once with NULLs: three rows.'),
('sql', 'output', 'hard', 'What does this query return?', '-- t(x): (1), (2), (3)
SELECT COUNT(*) FROM t
WHERE x NOT IN (1, NULL);', ARRAY['0', '2', '1', '3'], 0, true, 'Comparing anything with NULL is neither true nor false.', 'x <> NULL is unknown, so NOT IN can never be true and no row passes.'),
('sql', 'output', 'hard', 'x is an integer column. What does this query return?', '-- t(x): (10), (NULL), (20)
SELECT SUM(x) / COUNT(*) FROM t;', ARRAY['10', '15', '30', 'NULL'], 0, true, 'SUM ignores NULL. Does COUNT(*)?', 'SUM is 30, but COUNT(*) counts all three rows, so 30 / 3 = 10. AVG(x) would give 15.'),
('sql', 'output', 'hard', 'Which rank does Cy get?', '-- scores(name, pts): (''Ana'', 90), (''Bo'', 90), (''Cy'', 80)
SELECT r FROM (
  SELECT name, RANK() OVER (ORDER BY pts DESC) AS r
  FROM scores
) q WHERE name = ''Cy'';', ARRAY['3', '2', '1', '4'], 0, true, 'RANK leaves a gap after a tie. DENSE_RANK does not.', 'Ana and Bo share rank 1, so RANK skips 2 and Cy gets 3.'),
('sql', 'bug', 'easy', 'This should list users with no email, but it always returns nothing. Why?', 'SELECT name FROM users
WHERE email = NULL;', ARRAY['NULL must be tested with IS NULL', 'NULL needs quotes around it', 'name must be in the WHERE clause', 'The query needs GROUP BY'], 0, false, 'NULL is never equal to anything, not even itself.', 'email = NULL is unknown for every row. Use email IS NULL.'),
('sql', 'bug', 'easy', 'Why does this query fail?', 'SELECT name, age users
WHERE age > 18;', ARRAY['The FROM keyword is missing', 'WHERE must come before SELECT', 'age cannot be compared with a number', 'The columns need brackets'], 0, false, 'Read it aloud: select what, from where?', 'The table name follows the columns with no FROM, so the database never learns where to look.'),
('sql', 'bug', 'easy', 'The goal was to delete order 7. What went wrong?', 'DELETE FROM orders;', ARRAY['There is no WHERE, so every order is deleted', 'DELETE needs a star before FROM', 'Only empty tables can use DELETE', 'It deletes the first order only'], 0, false, 'Which part of the statement mentions 7?', 'Without WHERE id = 7 the statement applies to the whole table.'),
('sql', 'bug', 'moderate', 'Why is this query rejected?', 'SELECT dept, AVG(pay) FROM emp
WHERE AVG(pay) > 50
GROUP BY dept;', ARRAY['Aggregates belong in HAVING, not WHERE', 'AVG needs a DISTINCT keyword', 'GROUP BY must come before WHERE', 'dept cannot be selected here'], 0, false, 'WHERE runs before the groups exist.', 'WHERE filters single rows before grouping. A condition on AVG has to go in HAVING.'),
('sql', 'bug', 'moderate', 'Standard SQL rejects this query. Why?', 'SELECT name, COUNT(*)
FROM emp
GROUP BY dept;', ARRAY['name is neither grouped nor aggregated', 'COUNT(*) cannot appear with GROUP BY', 'dept must be written before FROM', 'GROUP BY needs an ORDER BY'], 0, false, 'One group holds many names. Which one should be shown?', 'Each selected column must be in GROUP BY or inside an aggregate. Here it should be dept, not name.'),
('sql', 'bug', 'moderate', 'There are 10 users and 10 orders, but this returns 100 rows. Why?', 'SELECT u.name, o.total
FROM users u, orders o;', ARRAY['There is no join condition, so every pair is returned', 'The aliases are too short', 'Each order was saved ten times', 'The comma works like UNION'], 0, false, '10 times 10 is 100.', 'Listing two tables without a condition makes a cross join. Add WHERE o.user_id = u.id or use JOIN ... ON.'),
('sql', 'bug', 'hard', 'Users without a paid order are missing, even with LEFT JOIN. Why?', 'SELECT u.name, o.id
FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE o.status = ''paid'';', ARRAY['WHERE removes the NULL rows; the test belongs in ON', 'LEFT JOIN should come after WHERE', 'status must be selected first', 'LEFT JOIN only keeps the right table'], 0, false, 'What is o.status for a user with no order?', 'For unmatched users o.status is NULL, so WHERE drops them. Move the status test into the ON clause.'),
('sql', 'bug', 'hard', 'Inactive admins still show up. Why?', 'SELECT name FROM staff
WHERE role = ''admin''
   OR role = ''host''
  AND active = 1;', ARRAY['AND binds before OR, so active only applies to hosts', 'OR cannot be used twice on one column', 'active = 1 should be active = ''1''', 'The rows need DISTINCT'], 0, false, 'Add brackets where the database adds them.', 'It reads as admin OR (host AND active). Brackets around the two role tests fix it.'),
('sql', 'bug', 'hard', 'bans.user_id contains one NULL. Why does this return no rows at all?', 'SELECT name FROM users
WHERE id NOT IN
  (SELECT user_id FROM bans);', ARRAY['One NULL makes NOT IN unknown for every user', 'The subquery needs LIMIT 1', 'NOT IN only works on text', 'The subquery runs after the query ends'], 0, false, 'NOT IN is a chain of <> tests joined by AND.', 'id <> NULL is unknown, so the whole chain can never be true. NOT EXISTS handles this safely.'),
('sql', 'detective', 'easy', 'What does this query find?', 'SELECT DISTINCT city
FROM users;', ARRAY['Each city once', 'The number of cities', 'Users who live alone in a city', 'The first city only'], 0, false, 'DISTINCT is about repeats.', 'DISTINCT removes duplicate rows, so each city is listed once.'),
('sql', 'detective', 'easy', 'What does this query find?', 'SELECT * FROM products
ORDER BY price DESC
LIMIT 3;', ARRAY['The three most expensive products', 'The three cheapest products', 'Products that cost more than 3', 'The third product'], 0, false, 'DESC puts the largest value first.', 'Sorted from high to low, the first three rows are the most expensive.'),
('sql', 'detective', 'easy', 'What does this query count?', 'SELECT COUNT(*) FROM users
WHERE name LIKE ''A%'';', ARRAY['Names that start with A', 'Names that contain A anywhere', 'Names that end with A', 'Names that are exactly A'], 0, false, 'The percent sign stands for any text after it.', '''A%'' means an A followed by anything.'),
('sql', 'detective', 'moderate', 'What is this query after?', 'SELECT MAX(pay) FROM emp
WHERE pay < (SELECT MAX(pay)
             FROM emp);', ARRAY['The second-highest pay', 'The highest pay', 'The lowest pay', 'The average of the top two'], 0, false, 'Remove the top value, then look for the top again.', 'The inner query finds the highest pay. The outer one finds the highest below it.'),
('sql', 'detective', 'moderate', 'Who does this query find?', 'SELECT u.name FROM users u
LEFT JOIN orders o
  ON o.user_id = u.id
WHERE o.id IS NULL;', ARRAY['Users with no orders', 'Users with exactly one order', 'All users and their orders', 'Orders without a user'], 0, false, 'What fills the order columns when nothing matches?', 'Unmatched users get NULL order columns, and the filter keeps only those.'),
('sql', 'detective', 'moderate', 'What does this query uncover?', 'SELECT email FROM users
GROUP BY email
HAVING COUNT(*) > 1;', ARRAY['Emails used by more than one row', 'Users with more than one email', 'The most common email only', 'Emails that appear once'], 0, false, 'Each group is one email.', 'Groups larger than one mean the same email was saved more than once.'),
('sql', 'detective', 'hard', 'Who does this query find?', 'SELECT e.name FROM emp e
JOIN emp m ON e.boss_id = m.id
WHERE e.pay > m.pay;', ARRAY['People who earn more than their boss', 'Bosses who earn more than their team', 'People with the same pay as their boss', 'People who have no boss'], 0, false, 'The same table plays two parts: e and m.', 'e is the employee, m the boss. The filter keeps employees paid more than m.'),
('sql', 'detective', 'hard', 'What does this query return?', 'SELECT dept, name FROM (
  SELECT dept, name,
    ROW_NUMBER() OVER (
      PARTITION BY dept ORDER BY pay DESC
    ) AS rn
  FROM emp
) t WHERE rn = 1;', ARRAY['The top earner in each department', 'The top earner in the company', 'The first person hired in each department', 'Every department with one person'], 0, false, 'PARTITION BY restarts the numbering.', 'Rows are numbered by pay inside each department, and number 1 is the best paid.'),
('sql', 'detective', 'hard', 'What does the second column show?', 'SELECT day,
  SUM(amount) OVER (ORDER BY day)
FROM sales;', ARRAY['A running total up to each day', 'The total of all sales on every row', 'Each day''s sales only', 'The change since the day before'], 0, false, 'An ordered window grows row by row.', 'With ORDER BY in the window, each row sums everything up to and including that day.'),
('sql', 'reverse', 'easy', 'The query returned: Bo. Which condition was used?', '-- scores(name, pts): (''Ana'', 40), (''Bo'', 70)
SELECT name FROM scores
WHERE ____;', ARRAY['pts > 50', 'pts < 50', 'pts = 40', 'pts > 70'], 0, true, 'Bo has 70. Which test does only 70 pass?', '70 > 50 is true and 40 > 50 is false. pts > 70 would exclude Bo as well.'),
('sql', 'reverse', 'easy', 'The query returned: Cy, Bo, Ana. Fill the blank.', '-- people(name, age): (''Ana'', 20), (''Bo'', 30), (''Cy'', 40)
SELECT name FROM people
ORDER BY ____;', ARRAY['age DESC', 'age', 'age ASC', 'name ASC'], 0, true, 'The oldest comes first.', 'Cy is the oldest, so the sort runs from high age to low.'),
('sql', 'reverse', 'easy', 'The query returned: 90. Fill the blank.', '-- sales(amount): (20), (30), (40)
SELECT ____ FROM sales;', ARRAY['SUM(amount)', 'COUNT(amount)', 'MAX(amount)', 'MIN(amount)'], 0, true, 'No single row holds 90.', '20 + 30 + 40 = 90.'),
('sql', 'reverse', 'moderate', 'The query returned: HR, IT. Fill the blank.', '-- emp(name, dept): (''Ana'', ''IT''), (''Bo'', ''HR''), (''Cy'', ''IT'')
SELECT ____ FROM emp
ORDER BY dept;', ARRAY['DISTINCT dept', 'dept', 'ALL dept', 'COUNT(dept)'], 0, true, 'Three people, but only two rows came back.', 'DISTINCT collapses the two IT rows into one.'),
('sql', 'reverse', 'moderate', 'The query returned: Bo, Cy. Fill the blank.', '-- people(name, age): (''Ana'', 20), (''Bo'', 30), (''Cy'', 40), (''Di'', 50)
SELECT name FROM people
WHERE age ____ ORDER BY age;', ARRAY['BETWEEN 30 AND 40', 'BETWEEN 20 AND 40', '> 30', 'IN (20, 40)'], 0, true, 'Both ends of the range are included.', 'BETWEEN includes 30 and 40, which are Bo and Cy.'),
('sql', 'reverse', 'moderate', 'The query returned: IT. Fill the blank.', '-- emp(name, dept): (''Ana'', ''IT''), (''Bo'', ''HR''), (''Cy'', ''IT'')
SELECT dept FROM emp
GROUP BY dept HAVING ____;', ARRAY['COUNT(*) = 2', 'COUNT(*) = 1', 'COUNT(*) > 2', 'COUNT(*) > 0'], 0, true, 'Count the people in each department first.', 'IT is the only department with exactly two people.'),
('sql', 'reverse', 'hard', 'The query returned: 0, 5. Fill the blank.', '-- users(name, pts): (''Ana'', NULL), (''Bo'', 5)
SELECT ____ FROM users
ORDER BY name;', ARRAY['COALESCE(pts, 0)', 'pts', 'NULLIF(pts, 0)', 'COALESCE(pts, 5)'], 0, true, 'Something turned a NULL into a zero.', 'COALESCE returns its first value that is not NULL, so Ana''s NULL becomes 0.'),
('sql', 'reverse', 'hard', 'The query returned: low, high. Fill the blank.', '-- t(x): (3), (9)
SELECT CASE ____ END
FROM t ORDER BY x;', ARRAY['WHEN x < 5 THEN ''low'' ELSE ''high''', 'WHEN x > 5 THEN ''low'' ELSE ''high''', 'WHEN x < 5 THEN ''low''', 'WHEN x < 10 THEN ''low'' ELSE ''high'''], 0, true, '3 became low and 9 became high.', 'Only a cut at 5 with an ELSE gives low for 3 and high for 9.'),
('sql', 'reverse', 'hard', 'The query returned: Bo. Fill the blank.', '-- users(id, name): (1, ''Ana''), (2, ''Bo'')
-- orders(user_id): (1)
SELECT name FROM users u
WHERE ____;', ARRAY['NOT EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id)', 'EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id)', 'u.id IN (SELECT user_id FROM orders)', 'NOT EXISTS (SELECT 1 FROM orders o)'], 0, true, 'Bo is the user without an order. The subquery must know which user it is checking.', 'The linked NOT EXISTS keeps users with no matching order. Without the link, any order at all hides everyone.'),
('python', 'output', 'easy', 'What does this print?', 'print("5" + "3")', ARRAY['53', '8', '5 3', 'TypeError'], 0, true, 'Look at the quotes.', 'Both values are strings, so + joins them.'),
('python', 'output', 'easy', 'What does this print?', 'x = [1, 2, 3]
print(x[-1])', ARRAY['3', '1', '-1', 'IndexError'], 0, true, 'Negative positions count from the other end.', 'Index -1 is the last item.'),
('python', 'output', 'easy', 'What does this print?', 'print(7 // 2, 7 % 2)', ARRAY['3 1', '3.5 1', '4 1', '3 0.5'], 0, true, 'One operator drops the fraction, the other keeps the remainder.', '7 // 2 is 3 and the remainder is 1.'),
('python', 'output', 'moderate', 'What does this print?', 'a = [1, 2]
b = a
b.append(3)
print(a)', ARRAY['[1, 2, 3]', '[1, 2]', '[3]', '[1, 2, [3]]'], 0, true, 'How many lists were created?', 'b = a gives the same list a second name, so the change shows through a.'),
('python', 'output', 'moderate', 'What does this print?', 'print([i * i for i in range(5) if i % 2])', ARRAY['[1, 9]', '[0, 4, 16]', '[1, 3]', '[0, 1, 4, 9, 16]'], 0, true, 'i % 2 is truthy only for some numbers.', 'Only odd values pass: 1 and 3, squared to 1 and 9.'),
('python', 'output', 'moderate', 'What does this print?', 'print("mystery"[1:6:2])', ARRAY['ytr', 'mse', 'yst', 'yse'], 0, true, 'Start, stop, step.', 'Positions 1, 3 and 5 hold y, t and r.'),
('python', 'output', 'hard', 'What does this print?', 'def add(x, acc=[]):
    acc.append(x)
    return acc

add(1)
print(add(2))', ARRAY['[1, 2]', '[2]', '[1]', '[2, 1]'], 0, true, 'When is the default value created?', 'A default is built once, when the function is defined, so both calls share one list.'),
('python', 'output', 'hard', 'What does this print?', 'fs = [lambda: i for i in range(3)]
print([f() for f in fs])', ARRAY['[2, 2, 2]', '[0, 1, 2]', '[0, 0, 0]', '[3, 3, 3]'], 0, true, 'When does each lambda look up i?', 'The lambdas read i when called. By then the loop has finished and i is 2.'),
('python', 'output', 'hard', 'What does this print?', 'def g():
    try:
        return "try"
    finally:
        print("finally", end=" ")

print(g())', ARRAY['finally try', 'try finally', 'try', 'finally'], 0, true, 'finally runs before the caller gets the value.', 'The finally block prints first, and only then does the outer print receive "try".'),
('python', 'bug', 'easy', 'Why does this refuse to run?', 'for i in range(3)
    print(i)', ARRAY['The colon after range(3) is missing', 'range needs two numbers', 'i must be created before the loop', 'print needs quotes'], 0, false, 'Every block in Python opens the same way.', 'A for line must end with a colon.'),
('python', 'bug', 'easy', 'This crashes when someone types 20. Why?', 'age = input("Age: ")
if age >= 18:
    print("Welcome")', ARRAY['input() returns text, not a number', 'age is a reserved word', '18 needs quotes', 'if needs brackets'], 0, false, 'What type does input() hand back?', 'A string cannot be compared with an int. Wrap it: int(input(...)).'),
('python', 'bug', 'easy', 'It should print 1 to 5 but stops at 4. Which first line fixes it?', 'for n in range(1, 5):
    print(n)', ARRAY['for n in range(1, 6):', 'for n in range(0, 5):', 'for n in range(5):', 'for n in range(2, 6):'], 0, true, 'The stop value is never reached.', 'range stops before its second number, so it has to be 6.'),
('python', 'bug', 'moderate', 'It should remove every 2, but prints [1, 2, 3]. Why?', 'nums = [1, 2, 2, 3]
for n in nums:
    if n == 2:
        nums.remove(n)
print(nums)', ARRAY['Removing shifts the list while the loop walks it', 'remove() deletes only odd positions', 'n is a copy, so it never equals 2', 'remove() needs an index'], 0, false, 'What slides into the gap after a removal?', 'After removing the first 2, the second slides into its place and the loop steps past it.'),
('python', 'bug', 'moderate', 'total([1, 2, 3]) returns 1. What is wrong?', 'def total(xs):
    s = 0
    for x in xs:
        s += x
        return s', ARRAY['return is inside the loop', 's should start at 1', 's += x should be s = x', 'xs must be a tuple'], 0, false, 'Check the indentation.', 'The function returns during the first pass. return belongs one level to the left.'),
('python', 'bug', 'moderate', 'Calling hit() raises an UnboundLocalError. Which fix works?', 'count = 0

def hit():
    count += 1

hit()', ARRAY['Add global count inside hit()', 'Rename count to Count', 'Write count = count + 1', 'Move count = 0 below hit()'], 0, false, 'Assigning to a name makes it local.', 'The assignment makes count local to hit(), so it is read before it has a value. global count points it at the outer one.'),
('python', 'bug', 'hard', 'It should print [[1, 0], [0, 0]]. Which first line fixes it?', 'grid = [[0] * 2] * 2
grid[0][0] = 1
print(grid)', ARRAY['grid = [[0] * 2 for _ in range(2)]', 'grid = [[0, 0]] * 2', 'grid = list([[0] * 2] * 2)', 'grid = ([[0] * 2] * 2)[:]'], 0, true, 'How many separate rows exist?', 'Multiplying the outer list repeats the same row object. The comprehension builds a new row each time.'),
('python', 'bug', 'hard', 'It should print value but prints generic. Why?', 'try:
    int("x")
except Exception:
    print("generic")
except ValueError:
    print("value")', ARRAY['Exception is tested first and catches everything', 'int() raises a TypeError here', 'ValueError needs an as clause', 'Only one except is allowed'], 0, false, 'The first matching handler wins.', 'ValueError is a kind of Exception, so the broad handler catches it before the specific one is tried.'),
('python', 'bug', 'hard', 'Why does the max() call crash?', 'nums = (n for n in range(4))
print(sum(nums))
print(max(nums))', ARRAY['sum() already used up the generator', 'max() cannot read numbers from range', 'nums is a tuple', 'The generator starts at 0'], 0, false, 'Those round brackets do not make a tuple.', 'A generator can be walked once. After sum() it is empty, and max() of nothing is an error.'),
('python', 'detective', 'easy', 'What does f check?', 'def f(s):
    return s == s[::-1]', ARRAY['Whether s reads the same backwards', 'Whether s is empty', 'Whether s is sorted', 'Whether s has an even length'], 0, false, 'What does a step of -1 do?', 's[::-1] is s reversed, so f tests for a palindrome.'),
('python', 'detective', 'easy', 'What does f return?', 'def f(xs):
    m = xs[0]
    for x in xs:
        if x > m:
            m = x
    return m', ARRAY['The largest item', 'The smallest item', 'The last item', 'The sum of the items'], 0, false, 'When does m change?', 'm is replaced each time something bigger appears.'),
('python', 'detective', 'easy', 'What is printed at the end?', 'n = 10
while n > 3:
    n -= 3
print(n)', ARRAY['1', '3', '4', '0'], 0, true, 'Write down n after each pass.', '10, 7, 4, 1. The loop stops once n is not above 3.'),
('python', 'detective', 'moderate', 'Which numbers make f return True?', 'def f(n):
    return n > 0 and n & (n - 1) == 0', ARRAY['Powers of two', 'Even numbers', 'Prime numbers', 'Perfect squares'], 0, false, 'Try 8 and 7 in binary: 1000 and 0111.', 'A power of two has a single 1 bit, and n & (n - 1) clears it.'),
('python', 'detective', 'moderate', 'What does this print?', 'd = {}
for c in "banana":
    d[c] = d.get(c, 0) + 1
print(d)', ARRAY['{''b'': 1, ''a'': 3, ''n'': 2}', '{''a'': 3, ''b'': 1, ''n'': 2}', '{''b'': 1, ''a'': 1, ''n'': 1}', '{''b'': 0, ''a'': 2, ''n'': 1}'], 0, true, 'Dictionaries remember the order keys were added.', 'It counts each letter, and keys keep their first-seen order: b, a, n.'),
('python', 'detective', 'moderate', 'What does f compute?', 'def f(a, b):
    while b:
        a, b = b, a % b
    return a', ARRAY['The greatest common divisor', 'The least common multiple', 'a to the power of b', 'The larger of the two'], 0, false, 'Try f(12, 8) by hand.', 'This is Euclid''s algorithm. f(12, 8) is 4.'),
('python', 'detective', 'hard', 'How many times is f called in total for f(4)?', 'def f(n):
    if n < 2:
        return n
    return f(n - 1) + f(n - 2)

f(4)', ARRAY['9', '5', '4', '8'], 0, false, 'Draw the tree, and count the first call too.', 'Calls needed: f(0) 1, f(1) 1, f(2) 3, f(3) 5, f(4) 9.'),
('python', 'detective', 'hard', 'What does f do to a grid?', 'def f(rows):
    return [list(t) for t in zip(*rows)]', ARRAY['Swaps its rows and columns', 'Turns it upside down', 'Flattens it to one list', 'Sorts every row'], 0, false, 'The star hands each row to zip separately.', 'zip groups the first items together, then the second items, so columns become rows.'),
('python', 'detective', 'hard', 'What does this print?', 'x = {True: "a", 1: "b", 1.0: "c"}
print(x)', ARRAY['{True: ''c''}', '{True: ''a'', 1: ''b'', 1.0: ''c''}', '{1.0: ''c''}', '{True: ''a''}'], 0, true, 'True == 1 == 1.0.', 'The three keys are equal, so there is one entry. It keeps the first key and the last value.'),
('python', 'reverse', 'easy', 'The output was: 0 2 4. Fill the blank.', 'print(*range(____))', ARRAY['0, 5, 2', '0, 4, 2', '2, 5, 2', '0, 3, 2'], 0, true, 'The stop value itself is never included.', 'Counting by 2 from 0 and stopping before 5 gives 0, 2, 4.'),
('python', 'reverse', 'easy', 'The output was: HELLO. Fill the blank.', 'print("hello".____)', ARRAY['upper()', 'capitalize()', 'title()', 'casefold()'], 0, true, 'Every letter changed, not only the first.', 'upper() turns every letter into a capital.'),
('python', 'reverse', 'easy', 'The output was: a-b-c. Fill the blank.', 'print(____)', ARRAY['"-".join("abc")', '"abc".join("-")', '"abc" + "-"', '"a-b-c".split("-")'], 0, true, 'The glue comes first.', 'join puts the string it is called on between the items.'),
('python', 'reverse', 'moderate', 'The output was: [3, 2, 1]. Fill the blank.', 'xs = [1, 2, 3]
print(____)', ARRAY['xs[::-1]', 'xs.reverse()', 'reversed(xs)', 'xs[-1:]'], 0, true, 'One of these changes the list but hands back None.', 'The slice returns a new reversed list. reverse() returns None, and reversed() returns an iterator.'),
('python', 'reverse', 'moderate', 'The output was: {''a'': 1, ''b'': 2}. Fill the blank.', 'print(dict(____))', ARRAY['zip("ab", [1, 2])', 'zip([1, 2], "ab")', '["a", 1, "b", 2]', 'enumerate("ab", 1)'], 0, true, 'dict wants pairs with the key first.', 'zip pairs a with 1 and b with 2. The others put the number first or give no pairs.'),
('python', 'reverse', 'moderate', 'The output was: [1, 2, 3, 4]. Fill the blank.', 'xs = [1, 2]
____
print(xs)', ARRAY['xs.extend([3, 4])', 'xs.append([3, 4])', 'xs.insert(2, [3, 4])', 'xs + [3, 4]'], 0, true, 'The new numbers sit side by side, not in a nested list.', 'extend adds each item. append and insert add the list as one item, and + leaves xs unchanged.'),
('python', 'reverse', 'hard', 'The output was: 6. Fill the blank.', 'from functools import reduce

print(reduce(____, [1, 2, 3], 0))', ARRAY['lambda a, b: a + b', 'lambda a, b: a * b', 'lambda a, b: b', 'max'], 0, true, 'The starting value is 0. Watch what multiplying does.', '0 + 1 + 2 + 3 = 6. Multiplying would stay at 0.'),
('python', 'reverse', 'hard', 'The output was: [(''bo'', 2), (''al'', 5)]. Fill the blank.', 'data = [("al", 5), ("bo", 2)]
print(sorted(data, key=____))', ARRAY['lambda p: p[1]', 'lambda p: p[0]', 'len', 'lambda p: -p[1]'], 0, true, '2 comes before 5.', 'Sorting by the second part puts 2 first. Sorting by name keeps al first.'),
('python', 'reverse', 'hard', 'The output was: 1 1 2 3 5. Fill the blank.', 'def gen():
    a, b = ____
    for _ in range(5):
        yield a
        a, b = b, a + b

print(*gen())', ARRAY['1, 1', '0, 1', '1, 0', '1, 2'], 0, true, 'The first value yielded is a.', 'Starting at 1, 1 yields 1, 1, 2, 3, 5. Starting at 0, 1 would begin with 0.'),
('c', 'output', 'easy', 'What does this print?', 'printf("%d", 7 / 2);', ARRAY['3', '3.5', '4', '1'], 0, true, 'Both numbers are ints.', 'Integer division drops the fraction.'),
('c', 'output', 'easy', 'What does this print?', 'int i = 5;
int a = i++;
printf("%d %d", a, i);', ARRAY['5 6', '6 6', '5 5', '6 5'], 0, true, 'The ++ sits after the i.', 'a gets the old value, and then i goes up.'),
('c', 'output', 'easy', 'What does this print?', 'char s[] = "code";
printf("%zu", strlen(s));', ARRAY['4', '5', '3', '8'], 0, true, 'Does strlen count the hidden end marker?', 'strlen counts characters before the terminator, so 4.'),
('c', 'output', 'moderate', 'What does this print?', 'int a[] = {10, 20, 30};
int *p = a;
p++;
printf("%d", *p + 1);', ARRAY['21', '20', '30', '11'], 0, true, 'The star is applied before the plus.', 'p now points at 20, and *p + 1 is 21.'),
('c', 'output', 'moderate', 'What does this print?', 'for (int i = 0; i < 5; i++) {
    if (i == 2) continue;
    if (i == 4) break;
    printf("%d ", i);
}', ARRAY['0 1 3', '0 1 2 3', '0 1', '0 1 3 4'], 0, true, 'One keyword skips a turn, the other ends the loop.', '2 is skipped, and the loop ends before 4 is printed.'),
('c', 'output', 'moderate', 'What does this print?', 'int x = 2;
switch (x) {
    case 1: printf("A");
    case 2: printf("B");
    case 3: printf("C"); break;
    default: printf("D");
}', ARRAY['BC', 'B', 'BCD', 'ABC'], 0, true, 'Which cases have a break?', 'Case 2 has no break, so it falls through into case 3 and stops there.'),
('c', 'output', 'hard', 'What does this print?', 'int a = 0, b = 5;
if (a && ++b) {
    b = 100;
}
printf("%d %d", a, b);', ARRAY['0 5', '0 6', '0 100', '1 6'], 0, true, 'Does the right side of && always run?', 'a is 0, so && already knows the answer and never evaluates ++b.'),
('c', 'output', 'hard', 'What does this print?', 'void f(int n) {
    if (n == 0) return;
    f(n - 1);
    printf("%d", n);
    f(n - 1);
}

f(3);', ARRAY['1213121', '123', '321123', '3213123'], 0, true, 'Work out f(2) first, then wrap 3 in the middle.', 'f(2) prints 121, so f(3) prints 121, then 3, then 121.'),
('c', 'output', 'hard', 'What does this print?', 'unsigned int u = 1;
int i = -2;
printf("%s", (u + i > 0) ? "positive" : "negative");', ARRAY['positive', 'negative', '-1', '0'], 0, true, 'What happens to i when it meets an unsigned value?', 'i is converted to unsigned, so the sum wraps around to a very large positive number.'),
('c', 'bug', 'easy', 'It prints five even though x is 3. Why?', 'int x = 3;
if (x = 5)
    printf("five");
else
    printf("not five");', ARRAY['= assigns 5 instead of comparing', 'x must be a char', 'The if needs curly braces', 'else is never allowed after printf'], 0, false, 'Count the equals signs.', 'x = 5 stores 5 and counts as true. The comparison is x == 5.'),
('c', 'bug', 'easy', 'This often crashes when a number is typed. What is missing?', 'int n;
scanf("%d", n);', ARRAY['The & before n', 'A newline in the format', 'A return statement', 'Quotes around n'], 0, false, 'scanf needs to know where to store the value.', 'scanf needs the address, &n. Here it treats an uninitialised number as an address.'),
('c', 'bug', 'easy', 'It should print hi three times but prints it once. Why?', 'for (int i = 1; i <= 3; i++);
    printf("hi ");', ARRAY['The semicolon after for(...) is the whole loop body', 'i should start at 0', 'printf cannot be used in a loop', 'i <= 3 should be i < 3'], 0, false, 'Look closely at the end of the first line.', 'The loop runs an empty statement three times, and printf runs once afterwards.'),
('c', 'bug', 'moderate', 'What is wrong here?', 'int a[5];
for (int i = 0; i <= 5; i++)
    a[i] = 0;', ARRAY['It writes past the end of the array', 'a must be static', 'i must start at 1', 'Arrays cannot hold zero'], 0, false, 'What is the last valid index of a[5]?', 'Valid indexes are 0 to 4. i <= 5 also writes a[5], which is undefined behaviour.'),
('c', 'bug', 'moderate', 'x and y are unchanged after the call. Why?', 'void swap(int a, int b) {
    int t = a;
    a = b;
    b = t;
}

int x = 1, y = 2;
swap(x, y);', ARRAY['swap only changes its own copies', 't must be static', 'swap needs to return a', 'x and y must be const'], 0, false, 'C passes arguments by value.', 'a and b are copies. To change the originals, pass pointers.'),
('c', 'bug', 'moderate', 'It should print 1.5 but prints 1.0. Which first line fixes it?', 'float avg = (1 + 2) / 2;
printf("%.1f", avg);', ARRAY['float avg = (1 + 2) / 2.0;', 'float avg = (float)((1 + 2) / 2);', 'double avg = (1 + 2) / 2;', 'float avg = (1 + 2) / 2 * 1.0;'], 0, true, 'The fraction is lost before the result is stored.', '3 / 2 is integer division. Making one side 2.0 keeps the fraction.'),
('c', 'bug', 'hard', 'The caller gets garbage from this function. Why?', 'char *name(void) {
    char buf[8] = "joker";
    return buf;
}', ARRAY['buf no longer exists after the function returns', 'buf is too small for joker', 'char * cannot be returned', 'The string has no terminator'], 0, false, 'Where does buf live?', 'buf is a local array, so its memory is released on return and the pointer dangles.'),
('c', 'bug', 'hard', 'What is wrong with this code?', 'char *s = "wine";
s[0] = ''m'';', ARRAY['It tries to change a string literal', '''m'' should be "m"', 's[0] is the length of the string', 's needs malloc before it can be read'], 0, false, 'Compare char *s with char s[].', 'String literals may be stored in read-only memory. char s[] = "wine" makes a copy you can edit.'),
('c', 'bug', 'hard', 'What is the hidden bug?', 'char *copy = malloc(strlen(src));
strcpy(copy, src);', ARRAY['There is no room for the terminator', 'strcpy arguments are the wrong way round', 'malloc needs a cast in C', 'strlen counts one too many'], 0, false, 'strcpy copies one more byte than strlen reports.', 'strcpy also writes the final ''\0'', so malloc needs strlen(src) + 1.'),
('c', 'detective', 'easy', 'What does f return?', 'int f(int n) {
    return n % 2 == 0;
}', ARRAY['1 when n is even, otherwise 0', 'Half of n', 'The remainder of n', '1 when n is odd, otherwise 0'], 0, false, 'A comparison in C has a value.', 'The comparison gives 1 for even numbers and 0 for odd ones.'),
('c', 'detective', 'easy', 'What does f return?', 'int f(int a[], int n) {
    int c = 0;
    for (int i = 0; i < n; i++)
        if (a[i] > 0) c++;
    return c;
}', ARRAY['How many items are positive', 'The sum of the positive items', 'The largest item', 'The position of the first positive item'], 0, false, 'c goes up by one, not by a[i].', 'It adds 1 for each item above zero.'),
('c', 'detective', 'easy', 'What is printed at the end?', 'int x = 1;
for (int i = 0; i < 4; i++)
    x *= 2;
printf("%d", x);', ARRAY['16', '8', '32', '4'], 0, true, 'How many times does the loop run?', 'x doubles four times: 2, 4, 8, 16.'),
('c', 'detective', 'moderate', 'What does f return?', 'int f(char *s) {
    int n = 0;
    while (*s++) n++;
    return n;
}', ARRAY['The length of the string', 'The first character', 'The number of spaces', 'The last character code'], 0, false, 'The loop ends at the zero byte.', 'It steps through the characters until the terminator, counting as it goes. It is strlen.'),
('c', 'detective', 'moderate', 'What do these lines do to a and b?', 'a = a ^ b;
b = a ^ b;
a = a ^ b;', ARRAY['Swap their values', 'Set both to zero', 'Copy a into b', 'Raise a to the power b'], 0, false, 'Try a = 1 and b = 2.', 'XOR twice with the same value cancels out, so the two values trade places.'),
('c', 'detective', 'moderate', 'What does f do with 1234?', 'int f(int n) {
    int r = 0;
    while (n > 0) {
        r = r * 10 + n % 10;
        n /= 10;
    }
    return r;
}', ARRAY['Returns 4321', 'Returns 10', 'Returns 4', 'Returns 1234'], 0, false, 'n % 10 takes the last digit each time.', 'It peels digits off the end and builds a number from them, which reverses it.'),
('c', 'detective', 'hard', 'What does f count?', 'int f(unsigned n) {
    int c = 0;
    while (n) {
        n &= n - 1;
        c++;
    }
    return c;
}', ARRAY['The 1 bits in n', 'The digits in n', 'The zero bits in n', 'The divisors of n'], 0, false, 'Try n = 6, which is 110.', 'n & (n - 1) removes the lowest 1 bit, so the loop runs once per 1 bit.'),
('c', 'detective', 'hard', 'What does this print?', 'int a[3][4];
printf("%zu", sizeof(a) / sizeof(a[0]));', ARRAY['3', '4', '12', '48'], 0, true, 'a[0] is a whole row.', 'The full array is three rows, and a[0] is one row, so the result is 3.'),
('c', 'detective', 'hard', 'What does this print?', 'int f(int n) {
    static int total = 0;
    total += n;
    return total;
}

f(2);
f(3);
printf("%d", f(4));', ARRAY['9', '4', '0', '7'], 0, true, 'What does static do to a local variable?', 'total keeps its value between calls: 2, 5, 9.'),
('c', 'reverse', 'easy', 'The output was: 3.50. Fill the blank.', 'printf("____", 3.5);', ARRAY['%.2f', '%f', '%.1f', '%5.1f'], 0, true, 'Count the digits after the point.', '.2 asks for exactly two decimals. Plain %f prints six.'),
('c', 'reverse', 'easy', 'The output was: 5 4 3 2 1. Fill the blank.', 'for (int i = 5; ____; i--)
    printf("%d ", i);', ARRAY['i > 0', 'i >= 0', 'i > 1', 'i > 5'], 0, true, '1 is printed and 0 is not.', 'The loop must still run at 1 and stop at 0.'),
('c', 'reverse', 'easy', 'The output was: Z. Fill the blank.', 'char c = ''A'';
printf("%c", ____);', ARRAY['c + 25', 'c + 26', '''c'' + 25', 'c + 24'], 0, true, 'How many steps from the first letter to the last?', 'Z is 25 places after A.'),
('c', 'reverse', 'moderate', 'The output was: 30. Fill the blank.', 'int a[] = {10, 20, 30};
printf("%d", ____);', ARRAY['*(a + 2)', '*a + 2', '*(a + 1)', 'a[1] + 2'], 0, true, 'Move first, then read.', 'a + 2 points at the third item. *a + 2 reads 10 and then adds 2.'),
('c', 'reverse', 'moderate', 'The output was: 8. Fill the blank.', 'int x = 1;
x ____;
printf("%d", x);', ARRAY['<<= 3', '<<= 2', '*= 3', '+= 8'], 0, true, 'Each left shift doubles.', 'Shifting 1 left by three gives 8.'),
('c', 'reverse', 'moderate', 'The output was: 42. Fill the blank.', 'void set(int *p) {
    ____
}

int x = 0;
set(&x);
printf("%d", x);', ARRAY['*p = 42;', 'int q = 42;', 'int v = *p; v = 42;', 'p = &(int){42};'], 0, true, 'Change what p points at, not p itself.', '*p = 42 writes to x. The others change only local variables.'),
('c', 'reverse', 'hard', 'f(5) printed 120. Fill the blank.', 'int f(int n) {
    return ____;
}

printf("%d", f(5));', ARRAY['n <= 1 ? 1 : n * f(n - 1)', 'n <= 1 ? 0 : n * f(n - 1)', 'n <= 1 ? 1 : n + f(n - 1)', 'n <= 0 ? 0 : n * f(n - 1)'], 0, true, 'What must the smallest case return for the product to survive?', '5 x 4 x 3 x 2 x 1 = 120. A base case of 0 would make everything 0.'),
('c', 'reverse', 'hard', 'The output was: ABC. Fill the blank.', 'char s[] = "abc";
for (char *p = s; *p; p++)
    ____;
printf("%s", s);', ARRAY['*p -= 32', '*p = ''A''', '*p -= ''a''', '*p = *s'], 0, true, 'In ASCII, a is 97 and A is 65.', 'Capitals sit 32 places below their small letters.'),
('c', 'reverse', 'hard', 'b(11) printed 1011. Fill the blank.', 'void b(int n) {
    if (n > 1) b(n / 2);
    printf("%d", ____);
}

b(11);', ARRAY['n % 2', 'n / 2', 'n & 2', 'n'], 0, true, 'Each call prints a single binary digit.', 'n % 2 is the last binary digit. The recursion prints the higher digits first.'),
('java', 'output', 'easy', 'What does this print?', 'System.out.println(1 + 2 + "3");', ARRAY['33', '123', '6', 'Compile error'], 0, true, 'Work from left to right.', '1 + 2 is 3, and then joining "3" gives 33.'),
('java', 'output', 'easy', 'What does this print?', 'String s = "hello";
s.toUpperCase();
System.out.println(s);', ARRAY['hello', 'HELLO', 'Hello', 'null'], 0, true, 'What happened to the returned value?', 'Strings never change. toUpperCase() returns a new one, which is thrown away here.'),
('java', 'output', 'easy', 'What does this print?', 'int[] a = new int[3];
System.out.println(a[1]);', ARRAY['0', 'null', '1', 'Compile error'], 0, true, 'Java fills new arrays with something.', 'A new int array is filled with zeros.'),
('java', 'output', 'moderate', 'What does this print?', 'String a = "hi";
String b = new String("hi");
System.out.println((a == b) + " " + a.equals(b));', ARRAY['false true', 'true true', 'false false', 'true false'], 0, true, 'One test compares objects, the other compares text.', '== asks whether they are the same object. equals compares the characters.'),
('java', 'output', 'moderate', 'What does this print?', 'int x = 5;
x = x++ + ++x;
System.out.println(x);', ARRAY['12', '11', '10', '13'], 0, true, 'What is x between the two terms?', 'x++ gives 5 and leaves x at 6. ++x then gives 7, and 5 + 7 = 12.'),
('java', 'output', 'moderate', 'What does this print?', 'StringBuilder sb = new StringBuilder("abc");
sb.reverse().append("!");
System.out.println(sb);', ARRAY['cba!', 'abc!', '!cba', 'abc'], 0, true, 'Unlike String, a StringBuilder can change.', 'reverse() changes sb itself, and append adds to the end.'),
('java', 'output', 'hard', 'What does this print?', 'Integer a = 127, b = 127;
Integer c = 128, d = 128;
System.out.println((a == b) + " " + (c == d));', ARRAY['true false', 'true true', 'false false', 'false true'], 0, true, 'Java reuses small Integer objects.', 'Values from -128 to 127 are cached, so a and b are one object. 128 creates two.'),
('java', 'output', 'hard', 'What does f() return?', 'static int f() {
    try {
        return 1;
    } finally {
        return 2;
    }
}

System.out.println(f());', ARRAY['2', '1', '12', 'Compile error'], 0, true, 'Who gets the last word?', 'A return in finally replaces the one from try.'),
('java', 'output', 'hard', 'What does this print?', 'class A {
    A() { show(); }
    void show() { System.out.print("A"); }
}
class B extends A {
    int x = 7;
    void show() { System.out.print("B" + x); }
}

new B();', ARRAY['B0', 'B7', 'A', 'A7'], 0, true, 'Is x set before or after the parent constructor?', 'A''s constructor runs first and calls B''s show(), before x = 7 has happened.'),
('java', 'bug', 'easy', 'Why does this not compile?', 'int x = "5";', ARRAY['Text cannot be stored in an int', 'x is a reserved word', 'int needs a capital I', '5 is too small for an int'], 0, false, 'Look at the quotes.', '"5" is a String. Use 5, or Integer.parseInt("5").'),
('java', 'bug', 'easy', 'Why does this crash at the end?', 'int[] a = {1, 2, 3};
for (int i = 0; i <= a.length; i++)
    System.out.println(a[i]);', ARRAY['i reaches 3, which is past the last index', 'a.length should be a.length()', 'i must start at 1', 'println cannot print array items'], 0, false, 'What is the last valid index?', 'Valid indexes are 0 to 2. i <= a.length also tries a[3].'),
('java', 'bug', 'easy', 'Why does this not compile?', 'static int twice(int n) {
    int r = n * 2;
}', ARRAY['The return statement is missing', 'r must be static', 'n cannot be multiplied', 'twice must be void to use int'], 0, false, 'The method promises an int.', 'It works out r and never returns it.'),
('java', 'bug', 'moderate', 'Typing quit never matches. Why?', 'String cmd = new Scanner(System.in).nextLine();
if (cmd == "quit")
    System.out.println("Bye");', ARRAY['== compares objects; use equals', 'nextLine() returns a char', 'quit is a reserved word', 'Scanner needs a file'], 0, false, 'Two strings can hold the same text and still be two objects.', 'The typed text is a new object. cmd.equals("quit") compares the characters.'),
('java', 'bug', 'moderate', 'Why does this throw ConcurrentModificationException?', 'List<Integer> nums =
    new ArrayList<>(List.of(1, 2, 3));
for (Integer n : nums)
    if (n == 1) nums.remove(n);', ARRAY['The list is changed while the loop reads it', 'Integer cannot be compared with 1', 'ArrayList cannot remove items', 'The list is empty'], 0, false, 'The name of the exception is a clue.', 'A for-each loop does not allow the list to be changed directly. removeIf works.'),
('java', 'bug', 'moderate', 'It should print 0.5 but prints 0.0. Which first line fixes it?', 'double half = 1 / 2;
System.out.println(half);', ARRAY['double half = 1 / 2.0;', 'double half = (double) (1 / 2);', 'float half = 1 / 2;', 'double half = 1 / 2 * 1.0;'], 0, true, 'The fraction is lost before the value is stored.', '1 / 2 is integer division. Making one side 2.0 keeps the fraction.'),
('java', 'bug', 'hard', 'Why does this throw an exception?', 'List<Integer> nums = List.of(10, 20);
nums.add(30);', ARRAY['List.of makes a list that cannot change', '30 must be a String', 'add needs an index first', 'The list can hold only even numbers'], 0, false, 'How is it different from new ArrayList<>()?', 'List.of returns an unmodifiable list, so add throws UnsupportedOperationException.'),
('java', 'bug', 'hard', 'It should drop the value 1 and print [5, 2]. Which second line fixes it?', 'List<Integer> xs = new ArrayList<>(List.of(5, 2, 1));
xs.remove(1);
System.out.println(xs);', ARRAY['xs.remove(Integer.valueOf(1));', 'xs.remove(0);', 'xs.remove(xs.get(1));', 'xs.remove((int) 1);'], 0, true, 'remove has two versions: by position and by object.', 'An int means a position. Integer.valueOf(1) means the value.'),
('java', 'bug', 'hard', 'It prints false. Why?', 'class Tag {
    String n;
    Tag(String n) { this.n = n; }
    public boolean equals(Object o) {
        return o instanceof Tag t && t.n.equals(n);
    }
}

Set<Tag> s = new HashSet<>();
s.add(new Tag("a"));
System.out.println(s.contains(new Tag("a")));', ARRAY['Tag overrides equals but not hashCode', 'equals should compare with ==', 'HashSet cannot hold objects', 'contains needs an index'], 0, false, 'How does a HashSet choose where to look?', 'Equal objects need equal hash codes. Without hashCode, the set looks in the wrong bucket.'),
('java', 'detective', 'easy', 'When does f return true?', 'static boolean f(int n) {
    return n % 2 != 0;
}', ARRAY['When n is odd', 'When n is even', 'When n is zero', 'When n is negative'], 0, false, 'What remainder does 3 leave?', 'Odd numbers leave a remainder that is not 0.'),
('java', 'detective', 'easy', 'What does f count?', 'static int f(String s) {
    int c = 0;
    for (int i = 0; i < s.length(); i++)
        if ("aeiou".indexOf(s.charAt(i)) >= 0) c++;
    return c;
}', ARRAY['Lowercase vowels in s', 'All letters in s', 'Words in s', 'Letters that are not vowels'], 0, false, 'indexOf gives -1 when nothing is found.', 'A character found in aeiou adds one to the count.'),
('java', 'detective', 'easy', 'What is printed at the end?', 'int x = 100, steps = 0;
while (x > 1) {
    x /= 3;
    steps++;
}
System.out.println(steps);', ARRAY['4', '5', '3', '33'], 0, true, 'Remember that int division drops the fraction.', '100, 33, 11, 3, 1. That is four steps.'),
('java', 'detective', 'moderate', 'Which numbers make f return true?', 'static boolean f(int n) {
    if (n < 2) return false;
    for (int i = 2; i * i <= n; i++)
        if (n % i == 0) return false;
    return true;
}', ARRAY['Prime numbers', 'Odd numbers', 'Perfect squares', 'Even numbers'], 0, false, 'It gives up as soon as something divides n.', 'If no number up to the square root divides n, then n is prime.'),
('java', 'detective', 'moderate', 'What does this print?', 'Map<String, Integer> m = new TreeMap<>();
for (String w : "b a b c".split(" "))
    m.merge(w, 1, Integer::sum);
System.out.println(m);', ARRAY['{a=1, b=2, c=1}', '{b=2, a=1, c=1}', '{a=1, b=1, c=1}', '{b=1, a=1, c=1}'], 0, true, 'A TreeMap has its own idea of order.', 'merge counts each word, and a TreeMap keeps its keys sorted.'),
('java', 'detective', 'moderate', 'What does f do to the array?', 'static void f(int[] a) {
    for (int i = 0, j = a.length - 1; i < j; i++, j--) {
        int t = a[i];
        a[i] = a[j];
        a[j] = t;
    }
}', ARRAY['Reverses it', 'Sorts it', 'Shifts it left by one', 'Fills it with the first item'], 0, false, 'Two markers walk towards each other.', 'It swaps the outer pair, then the next pair in, until they meet.'),
('java', 'detective', 'hard', 'What does f find?', 'static int f(int[] a) {
    int best = a[0], cur = a[0];
    for (int i = 1; i < a.length; i++) {
        cur = Math.max(a[i], cur + a[i]);
        best = Math.max(best, cur);
    }
    return best;
}', ARRAY['The largest sum of neighbouring items', 'The largest single item', 'The sum of the whole array', 'The two largest items added'], 0, false, 'cur either carries on or starts again.', 'This is Kadane''s algorithm. It finds the best run of neighbouring items.'),
('java', 'detective', 'hard', 'What does this print?', 'Stream<Integer> s = Stream.of(1, 2, 3)
    .peek(n -> System.out.print(n));
System.out.println("done");', ARRAY['done', '123done', 'done123', '1done'], 0, true, 'Streams are lazy.', 'Nothing asks the stream for a result, so peek never runs.'),
('java', 'detective', 'hard', 'What does this print?', 'static void f(StringBuilder a, StringBuilder b) {
    a.append("1");
    b = new StringBuilder("2");
}

StringBuilder x = new StringBuilder("x");
StringBuilder y = new StringBuilder("y");
f(x, y);
System.out.println(x + " " + y);', ARRAY['x1 y', 'x1 2', 'x y', 'x1 y2'], 0, true, 'One line changes an object, the other only changes a name.', 'append changes the shared object. Assigning b points the local name elsewhere, and y is untouched.'),
('java', 'reverse', 'easy', 'The output was: el. Fill the blank.', 'String s = "hello";
System.out.println(s.____);', ARRAY['substring(1, 3)', 'substring(1, 2)', 'substring(2, 3)', 'substring(1)'], 0, true, 'The second number is where to stop, and is not included.', 'Positions 1 and 2 hold e and l.'),
('java', 'reverse', 'easy', 'The output was: 7. Fill the blank.', 'int a = -7;
System.out.println(____);', ARRAY['Math.abs(a)', 'Math.max(a, 0)', 'a * 1', '+a'], 0, true, 'The sign disappeared.', 'Math.abs gives the distance from zero. A plus sign alone changes nothing.'),
('java', 'reverse', 'easy', 'The output was: 2 4 6. Fill the blank.', 'for (int i = 2; i <= 6; ____)
    System.out.print(i + " ");', ARRAY['i += 2', 'i++', 'i += 4', 'i *= 2'], 0, true, 'What is the gap between the numbers?', 'Each number is 2 more than the last. Doubling would go 2, 4, 8.'),
('java', 'reverse', 'moderate', 'The output was: [1, 2, 3]. Fill the blank.', 'int[] a = {3, 1, 2};
Arrays.sort(a);
System.out.println(____);', ARRAY['Arrays.toString(a)', 'a.toString()', 'a.length', 'Arrays.asList(3, 1, 2)'], 0, true, 'Arrays do not print themselves nicely.', 'a.toString() prints a type and a hash. Arrays.toString lists the items.'),
('java', 'reverse', 'moderate', 'The output was: a,b,c. Fill the blank.', 'System.out.println(____);', ARRAY['String.join(",", "a", "b", "c")', '"abc".split(",")[0]', '"a" + "b" + "c"', 'String.join("", "a", "b", "c")'], 0, true, 'The separator comes first.', 'join puts its first argument between the others.'),
('java', 'reverse', 'moderate', 'The output was: 10. Fill the blank.', 'int sum = 0;
for (int i = ____; i > 0; i--)
    sum += i;
System.out.println(sum);', ARRAY['4', '5', '3', '10'], 0, true, 'Add the numbers down to 1.', '4 + 3 + 2 + 1 = 10.'),
('java', 'reverse', 'hard', 'The output was: [2, 4]. Fill the blank.', 'System.out.println(Stream.of(1, 2, 3, 4)
    .____
    .toList());', ARRAY['filter(n -> n % 2 == 0)', 'map(n -> n % 2 == 0)', 'map(n -> n * 2)', 'skip(2)'], 0, true, 'Two numbers vanished, and none changed.', 'filter keeps what passes the test. map would turn every item into something else.'),
('java', 'reverse', 'hard', 'The output was: Woof. Fill the blank.', 'class Dog {
    ____ { return "Woof"; }
}

System.out.println(new Dog());', ARRAY['public String toString()', 'public String tostring()', 'public String getName()', 'String print()'], 0, true, 'println asks every object the same question.', 'println calls toString(). Spelling and capitals must match exactly.'),
('java', 'reverse', 'hard', 'The output was: [ccc, bb, a]. Fill the blank.', 'List<String> w = new ArrayList<>(List.of("a", "ccc", "bb"));
w.sort(____);
System.out.println(w);', ARRAY['Comparator.comparing(String::length).reversed()', 'Comparator.comparing(String::length)', 'Comparator.naturalOrder()', 'null'], 0, true, 'The longest word comes first.', 'Comparing by length puts short words first, and reversed() flips it.');
