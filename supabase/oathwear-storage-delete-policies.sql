-- =====================================================================
-- OATHWEAR — السماح للأدمن بحذف الملفات القديمة من Storage
-- (اختياري). شغّله مرة واحدة في SQL Editor لو زر "Delete old files"
-- في صفحة Recompress All Photos قال إن Supabase مش مسموح بالحذف.
-- بيسمح للأدمن فقط، ولبكتين الصور بس.
-- =====================================================================

drop policy if exists "Admins can delete product images" on storage.objects;
create policy "Admins can delete product images"
  on storage.objects for delete
  using (bucket_id = 'product-images' and public.is_admin());

drop policy if exists "Admins can delete review images" on storage.objects;
create policy "Admins can delete review images"
  on storage.objects for delete
  using (bucket_id = 'review-images' and public.is_admin());
