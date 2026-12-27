-- The heatmap counts a student's answers of the tests by day from this index alone, instead of visiting each answer.
-- It takes the place of the one of 20261101000400, so that saving an answer writes in as many indexes as before.
drop index public.quiz_answers_question;
create index quiz_answers_question on public.quiz_answers (user_id, quiz_id, question_id) include (answered_at);
