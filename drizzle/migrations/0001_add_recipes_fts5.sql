-- Derived full-text search index for published recipes (Document 04 §10.1).
-- Synchronized inside atomic D1 batches on publish, edit, unpublish, hide, delete,
-- and canonical ingredient rename. Public queries always join against `recipes`
-- with `status = 'published'` so hidden, draft, or deleted recipes never leak.
CREATE VIRTUAL TABLE IF NOT EXISTS `recipes_fts` USING fts5(
	recipe_id UNINDEXED,
	title,
	description,
	ingredient_names,
	tokenize = 'unicode61'
);
