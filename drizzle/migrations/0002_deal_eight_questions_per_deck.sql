-- -1: time ran out and the server handed the question in blank.
ALTER TABLE public.answers DROP CONSTRAINT answers_choice_check;
ALTER TABLE public.answers ADD CONSTRAINT answers_choice_check CHECK (choice BETWEEN -1 AND 3);
COMMENT ON COLUMN public.answers.choice IS 'The option picked, 0 to 3. -1 when time ran out and the question was submitted without an answer.';

-- A new function, so the published site keeps the layout it knows until it is published again.
CREATE FUNCTION public.start_game(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE r public.rooms; v_dealt integer;
BEGIN
  SELECT * INTO r FROM public.rooms WHERE id = p_room_id FOR UPDATE;
  IF r.status IS DISTINCT FROM 'lobby' THEN RAISE EXCEPTION 'ALREADY_STARTED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.players WHERE room_id = p_room_id AND removed_at IS NULL) THEN
    RAISE EXCEPTION 'NO_PLAYERS';
  END IF;
  -- Every deck gets easy x2, moderate x4, hard x2. The app shuffles each deck per player.
  INSERT INTO public.room_questions (room_id, language, position, question_id)
  SELECT p_room_id, q.language,
    (CASE q.deck WHEN 'output' THEN 0 WHEN 'bug' THEN 8 WHEN 'detective' THEN 16 ELSE 24 END)
      + (CASE q.difficulty WHEN 'easy' THEN 0 WHEN 'moderate' THEN 2 ELSE 6 END) + q.rn - 1,
    q.id
  FROM (
    SELECT id, language, deck, difficulty,
      row_number() OVER (PARTITION BY language, deck, difficulty ORDER BY random()) AS rn
    FROM public.questions
  ) q
  WHERE q.rn <= CASE q.difficulty WHEN 'moderate' THEN 4 ELSE 2 END;
  GET DIAGNOSTICS v_dealt = ROW_COUNT;
  -- 4 languages x 4 decks x 8. The caps above mean only the exact mix reaches this number.
  IF v_dealt <> 128 THEN RAISE EXCEPTION 'NOT_ENOUGH_QUESTIONS'; END IF;
  UPDATE public.rooms SET status = 'live', started_at = now() WHERE id = p_room_id;
END $$;
REVOKE EXECUTE ON FUNCTION public.start_game(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_game(uuid) TO service_role;
COMMENT ON FUNCTION public.start_room(uuid) IS 'DEPRECATED: replaced by start_game';

CREATE OR REPLACE FUNCTION public.room_standings(p_room_id uuid, p_hide_from integer, p_current integer)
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
    -- Blank hand-ins are left out, so they change neither the ranking nor the answered counts.
    LEFT JOIN public.answers a ON a.player_id = p.id AND a.choice >= 0
    WHERE p.room_id = p_room_id AND p.removed_at IS NULL
    GROUP BY p.id, ps.last_seen_at
  ) s
  ORDER BY 13
$$;