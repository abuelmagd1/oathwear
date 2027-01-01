-- تم تنفيذه بالفعل عندك (Success). محفوظ هنا للمرجع فقط.
-- بيخلّي إشعار الطلب الجديد يعرض التليفون بدل الإيميل (الإيميل اتشال من الـ Checkout).
create or replace function public.notify_new_order()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  perform public.log_and_notify(
    'New order — OATHWEAR',
    new.order_number || ' · ' || new.total || ' EGP · ' || coalesce(nullif(new.phone, ''), new.email, '')
      || case when new.payment_method <> 'cod' then ' · ⚠️ verify payment' else '' end,
    '/admin/orders'
  );
  return new;
end;
$function$;
