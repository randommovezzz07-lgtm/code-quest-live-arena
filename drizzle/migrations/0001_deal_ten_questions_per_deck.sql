ALTER TABLE public.room_questions DROP CONSTRAINT room_questions_position_check;
ALTER TABLE public.room_questions ADD CONSTRAINT room_questions_position_check CHECK (position BETWEEN 0 AND 39);
ALTER TABLE public.answers DROP CONSTRAINT answers_position_check;
ALTER TABLE public.answers ADD CONSTRAINT answers_position_check CHECK (position BETWEEN 0 AND 39);

CREATE OR REPLACE FUNCTION public.start_room(p_room_id uuid)
RETURNS void LANGUAGE plpgsql SET search_path TO 'public' AS $function$
DECLARE r public.rooms; v_dealt integer;
BEGIN
  SELECT * INTO r FROM public.rooms WHERE id = p_room_id FOR UPDATE;
  IF r.status IS DISTINCT FROM 'lobby' THEN RAISE EXCEPTION 'ALREADY_STARTED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.players WHERE room_id = p_room_id AND removed_at IS NULL) THEN
    RAISE EXCEPTION 'NO_PLAYERS';
  END IF;
  -- Every deck runs easy x3, moderate x5, hard x2, so all languages meet the same difficulty together.
  INSERT INTO public.room_questions (room_id, language, position, question_id)
  SELECT p_room_id, q.language,
    (CASE q.deck WHEN 'output' THEN 0 WHEN 'bug' THEN 10 WHEN 'detective' THEN 20 ELSE 30 END)
      + (CASE q.difficulty WHEN 'easy' THEN 0 WHEN 'moderate' THEN 3 ELSE 8 END) + q.rn - 1,
    q.id
  FROM (
    SELECT id, language, deck, difficulty,
      row_number() OVER (PARTITION BY language, deck, difficulty ORDER BY random()) AS rn
    FROM public.questions
  ) q
  WHERE q.rn <= CASE q.difficulty WHEN 'easy' THEN 3 WHEN 'moderate' THEN 5 ELSE 2 END;
  GET DIAGNOSTICS v_dealt = ROW_COUNT;
  IF v_dealt <> 160 THEN RAISE EXCEPTION 'NOT_ENOUGH_QUESTIONS'; END IF;
  UPDATE public.rooms SET status = 'live', started_at = now() WHERE id = p_room_id;
END $function$;