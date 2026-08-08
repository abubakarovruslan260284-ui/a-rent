-- 0008: тип объекта (пресет мастера) — определяет словарь и поля интерфейса.
alter table properties add column if not exists kind text not null default 'units'
  check (kind in ('units','whole','apartment','parking','portfolio'));
-- units = здание с помещениями, whole = сдаётся целиком, apartment = квартира/дом,
-- parking = гаражи/боксы, portfolio = отдельные помещения
