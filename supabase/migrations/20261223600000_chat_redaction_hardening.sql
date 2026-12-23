-- Güven denetimi (23 Aralık 2026) M-02: sohbet maskeleme sertleştirme. Eski desen yalnızca standart biçimli telefon,
-- e-posta ve IBAN'ı yakalıyordu; "0 5 5 5 1 2 3 4 5 6 7", "0555.123.45.67", "@ustamehmet" (platform dışı kanal) geçiyordu.
create or replace function fuwu_private.redact_contact(p text) returns text
language sql immutable set search_path='' as $$
 select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(p,
  'TR[[:space:]]?[0-9]{2}([[:space:]]?[0-9]{4}){5}[[:space:]]?[0-9]{2}','[IBAN gizlendi]','gi'),
  '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}','[e-posta gizlendi]','g'),
  '(\+?90[[:space:].-]?)?\(?0?[2-58][0-9]{2}\)?[[:space:].-]?[0-9]{3}[[:space:].-]?[0-9]{2}[[:space:].-]?[0-9]{2}','[numara gizlendi]','g'),
  -- Ayraçlı/boşluklu 10+ rakam (0 5 5 5 …, 0555.123.45.67, 0555-123-4567): aralara en fazla 2 ayraç.
  '(\+?[0-9][[:space:].()-]{0,2}){9,14}[0-9]','[numara gizlendi]','g'),
  -- Sosyal medya/mesajlaşma hesabı (@kullanıcı): iletişim platform dışına taşınmasın.
  '(^|[[:space:]])@[A-Za-z0-9_.]{3,30}','\1[hesap gizlendi]','g')
$$;
