-- Rename groupNo back to groupId on both Tag and Group.
--
-- The previous migration introduced "groupNo"; the field is called groupId
-- everywhere else in the project, so this restores that name. A separate migration
-- rather than an edit to the previous one: that migration has already been applied,
-- and rewriting an applied migration both breaks Prisma's checksum and leaves any
-- database that already ran it stranded on the old column name.
--
-- Guarded with IF EXISTS so it is a no-op on a database that somehow already has
-- the new name, which keeps re-running the chain safe.

-- AlterTable: Tag.groupNo -> Tag.groupId
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'Tag' AND column_name = 'groupNo'
  ) THEN
    ALTER TABLE "Tag" RENAME COLUMN "groupNo" TO "groupId";
  END IF;
END $$;

-- AlterTable: Group.groupNo -> Group.groupId (the primary key column; the
-- Group_pkey constraint name is unaffected by a column rename)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'Group' AND column_name = 'groupNo'
  ) THEN
    ALTER TABLE "Group" RENAME COLUMN "groupNo" TO "groupId";
  END IF;
END $$;

-- RenameIndex: keep the index name in step with the column it covers, so it matches
-- what Prisma generates from @@index([groupId]).
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = current_schema() AND indexname = 'Tag_groupNo_idx'
  ) THEN
    ALTER INDEX "Tag_groupNo_idx" RENAME TO "Tag_groupId_idx";
  END IF;
END $$;
