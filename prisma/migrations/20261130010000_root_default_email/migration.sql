UPDATE "AdminUser" AS root
SET "email" = 'lee@msventures.in'
WHERE root."loginId" = 'root'
  AND root."role" = 'ROOT'
  AND (root."email" IS NULL OR lower(root."email") = 'root@msv.local')
  AND NOT EXISTS (
    SELECT 1 FROM "AdminUser" AS other
    WHERE other."id" <> root."id" AND lower(other."email") = 'lee@msventures.in'
  );
