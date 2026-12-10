-- ============================================================================
-- Starter data for local development and first launch.
-- The packages, monthly prices, contents and savings returns are Luxuriate's
-- real 2027 list (supplied 2026-12-09), with the ₦3,000 registration fee.
-- Edit them in Admin → Packages.
-- Collection points, terms and contact details come from migration
-- 20261206000200 (edit them in Admin → Settings).
-- ============================================================================

insert into public.collection_points (id, name, address, state, sort_order) values
  ('00000000-0000-4000-8000-000000000106', 'Port Harcourt', 'New Market, Borokiri, Port Harcourt', 'Rivers', 1),
  ('00000000-0000-4000-8000-000000000107', 'Benin City', 'No. 53 PZ Road, off Sapele Road, Benin City', 'Edo', 2)
on conflict (id) do nothing;

insert into public.packages (id, cycle_year, slug, name, tagline, badge, theme, monthly_amount_kobo, registration_fee_kobo, savings_return_kobo, duration_months, start_month, due_day, sort_order) values ('00000000-0000-4000-8000-000000000201', 2027, 'student', 'Student', 'Light, smart essentials for students and young singles.', null, 'oat', 850000, 300000, 2000000, 12, '2027-01-01', 31, 1) on conflict (id) do nothing;
insert into public.package_items (package_id, name, quantity, unit, sort_order) values
  ('00000000-0000-4000-8000-000000000201', 'Rice (10kg bag)', 1, 'bags', 1),
  ('00000000-0000-4000-8000-000000000201', 'Groundnut oil', 2, 'litres', 2),
  ('00000000-0000-4000-8000-000000000201', 'Sachet tomatoes', 0.5, 'cartons', 3),
  ('00000000-0000-4000-8000-000000000201', 'Indomie noodles (70g)', 1, 'cartons', 4),
  ('00000000-0000-4000-8000-000000000201', 'Milo (400g)', 1, 'packs', 5),
  ('00000000-0000-4000-8000-000000000201', 'Powdered milk (350g)', 1, 'packs', 6),
  ('00000000-0000-4000-8000-000000000201', 'Liquid milk', 5, '', 7),
  ('00000000-0000-4000-8000-000000000201', 'Golden Morn', 1, 'packs', 8),
  ('00000000-0000-4000-8000-000000000201', 'Cornflakes', 1, 'packs', 9),
  ('00000000-0000-4000-8000-000000000201', 'Sardines', 2, 'tins', 10),
  ('00000000-0000-4000-8000-000000000201', 'Checkers custard', 2, 'kg', 11),
  ('00000000-0000-4000-8000-000000000201', 'Butter (medium)', 1, '', 12),
  ('00000000-0000-4000-8000-000000000201', 'Sugar', 1, 'packs', 13),
  ('00000000-0000-4000-8000-000000000201', 'Soda', 1, 'packs', 14),
  ('00000000-0000-4000-8000-000000000201', 'Detergent powder', 1, 'packs', 15),
  ('00000000-0000-4000-8000-000000000201', 'Washing soap (bar)', 3, 'pieces', 16);

insert into public.packages (id, cycle_year, slug, name, tagline, badge, theme, monthly_amount_kobo, registration_fee_kobo, savings_return_kobo, duration_months, start_month, due_day, sort_order) values ('00000000-0000-4000-8000-000000000202', 2027, 'bronze', 'Bronze', 'The everyday staples for a small home.', null, 'oat', 1050000, 300000, 0, 12, '2027-01-01', 31, 2) on conflict (id) do nothing;
insert into public.package_items (package_id, name, quantity, unit, sort_order) values
  ('00000000-0000-4000-8000-000000000202', 'Rice (10kg bag)', 1, 'bags', 1),
  ('00000000-0000-4000-8000-000000000202', 'Groundnut oil', 3, 'litres', 2),
  ('00000000-0000-4000-8000-000000000202', 'Palm oil', 3, 'litres', 3),
  ('00000000-0000-4000-8000-000000000202', 'Indomie noodles (70g)', 1, 'cartons', 4),
  ('00000000-0000-4000-8000-000000000202', 'Sachet tomatoes', 1, 'cartons', 5),
  ('00000000-0000-4000-8000-000000000202', 'Spaghetti', 10, 'pieces', 6),
  ('00000000-0000-4000-8000-000000000202', 'Knorr cubes', 1, 'packs', 7),
  ('00000000-0000-4000-8000-000000000202', 'Maggi cubes', 1, 'packs', 8),
  ('00000000-0000-4000-8000-000000000202', 'Salt', 2, 'packs', 9),
  ('00000000-0000-4000-8000-000000000202', 'Dano milk (350g)', 1, 'packs', 10),
  ('00000000-0000-4000-8000-000000000202', 'Milo (400g)', 1, 'packs', 11),
  ('00000000-0000-4000-8000-000000000202', 'Liquid milk', 5, '', 12),
  ('00000000-0000-4000-8000-000000000202', 'Cornflakes', 1, 'packs', 13),
  ('00000000-0000-4000-8000-000000000202', 'Sugar', 1, 'packs', 14),
  ('00000000-0000-4000-8000-000000000202', 'Checkers custard', 1, 'kg', 15),
  ('00000000-0000-4000-8000-000000000202', 'Onions', 1, 'included', 16),
  ('00000000-0000-4000-8000-000000000202', 'Sardines', 3, 'tins', 17),
  ('00000000-0000-4000-8000-000000000202', 'Butter (medium)', 1, '', 18),
  ('00000000-0000-4000-8000-000000000202', 'Spices', 1, 'included', 19),
  ('00000000-0000-4000-8000-000000000202', 'Soda', 1, 'packs', 20);

insert into public.packages (id, cycle_year, slug, name, tagline, badge, theme, monthly_amount_kobo, registration_fee_kobo, savings_return_kobo, duration_months, start_month, due_day, sort_order) values ('00000000-0000-4000-8000-000000000203', 2027, 'silver', 'Silver', 'A 25kg bag of rice, yam and a fuller pantry.', null, 'sage', 1450000, 300000, 0, 12, '2027-01-01', 31, 3) on conflict (id) do nothing;
insert into public.package_items (package_id, name, quantity, unit, sort_order) values
  ('00000000-0000-4000-8000-000000000203', 'Rice (25kg bag)', 1, 'bags', 1),
  ('00000000-0000-4000-8000-000000000203', 'Groundnut oil', 3, 'litres', 2),
  ('00000000-0000-4000-8000-000000000203', 'Palm oil', 3, 'litres', 3),
  ('00000000-0000-4000-8000-000000000203', 'Indomie noodles (70g)', 1, 'cartons', 4),
  ('00000000-0000-4000-8000-000000000203', 'Sachet tomatoes', 1, 'cartons', 5),
  ('00000000-0000-4000-8000-000000000203', 'Spaghetti', 1, 'cartons', 6),
  ('00000000-0000-4000-8000-000000000203', 'Knorr cubes', 1, 'packs', 7),
  ('00000000-0000-4000-8000-000000000203', 'Maggi cubes', 1, 'packs', 8),
  ('00000000-0000-4000-8000-000000000203', 'Salt', 2, 'packs', 9),
  ('00000000-0000-4000-8000-000000000203', 'Dano milk (350g)', 1, 'packs', 10),
  ('00000000-0000-4000-8000-000000000203', 'Milo (400g)', 1, 'packs', 11),
  ('00000000-0000-4000-8000-000000000203', 'Liquid milk', 5, '', 12),
  ('00000000-0000-4000-8000-000000000203', 'Cornflakes', 1, 'packs', 13),
  ('00000000-0000-4000-8000-000000000203', 'Sugar', 1, 'packs', 14),
  ('00000000-0000-4000-8000-000000000203', 'Checkers custard', 1, 'kg', 15),
  ('00000000-0000-4000-8000-000000000203', 'Onions', 1, 'included', 16),
  ('00000000-0000-4000-8000-000000000203', 'Sardines', 4, 'tins', 17),
  ('00000000-0000-4000-8000-000000000203', 'Butter (small)', 1, '', 18),
  ('00000000-0000-4000-8000-000000000203', 'Spices', 1, 'included', 19),
  ('00000000-0000-4000-8000-000000000203', 'Yam', 3, 'tubers', 20),
  ('00000000-0000-4000-8000-000000000203', 'Soda', 1, 'packs', 21);

insert into public.packages (id, cycle_year, slug, name, tagline, badge, theme, monthly_amount_kobo, registration_fee_kobo, savings_return_kobo, duration_months, start_month, due_day, sort_order) values ('00000000-0000-4000-8000-000000000204', 2027, 'silver-pro', 'Silver Pro', 'A full 50kg bag of rice and more of everything.', null, 'sage', 1850000, 300000, 0, 12, '2027-01-01', 31, 4) on conflict (id) do nothing;
insert into public.package_items (package_id, name, quantity, unit, sort_order) values
  ('00000000-0000-4000-8000-000000000204', 'Rice (50kg bag)', 1, 'bags', 1),
  ('00000000-0000-4000-8000-000000000204', 'Groundnut oil', 3, 'litres', 2),
  ('00000000-0000-4000-8000-000000000204', 'Palm oil', 3, 'litres', 3),
  ('00000000-0000-4000-8000-000000000204', 'Indomie noodles (70g)', 1, 'cartons', 4),
  ('00000000-0000-4000-8000-000000000204', 'Sachet tomatoes', 1, 'cartons', 5),
  ('00000000-0000-4000-8000-000000000204', 'Spaghetti', 1, 'cartons', 6),
  ('00000000-0000-4000-8000-000000000204', 'Knorr cubes', 1, 'packs', 7),
  ('00000000-0000-4000-8000-000000000204', 'Maggi cubes', 1, 'packs', 8),
  ('00000000-0000-4000-8000-000000000204', 'Salt', 2, 'packs', 9),
  ('00000000-0000-4000-8000-000000000204', 'Dano milk (350g)', 1, 'packs', 10),
  ('00000000-0000-4000-8000-000000000204', 'Milo (400g)', 1, 'packs', 11),
  ('00000000-0000-4000-8000-000000000204', 'Liquid milk', 5, '', 12),
  ('00000000-0000-4000-8000-000000000204', 'Cornflakes', 1, 'packs', 13),
  ('00000000-0000-4000-8000-000000000204', 'Sugar', 1, 'packs', 14),
  ('00000000-0000-4000-8000-000000000204', 'Checkers custard', 1, 'kg', 15),
  ('00000000-0000-4000-8000-000000000204', 'Onions', 1, 'included', 16),
  ('00000000-0000-4000-8000-000000000204', 'Sardines', 4, 'tins', 17),
  ('00000000-0000-4000-8000-000000000204', 'Butter (medium)', 1, '', 18),
  ('00000000-0000-4000-8000-000000000204', 'Spices', 1, 'included', 19),
  ('00000000-0000-4000-8000-000000000204', 'Yam', 4, 'tubers', 20),
  ('00000000-0000-4000-8000-000000000204', 'Soda', 1, 'packs', 21);

insert into public.packages (id, cycle_year, slug, name, tagline, badge, theme, monthly_amount_kobo, registration_fee_kobo, savings_return_kobo, duration_months, start_month, due_day, sort_order) values ('00000000-0000-4000-8000-000000000210', 2027, 'double-silver', 'Double Silver', 'Silver times two: two bags of rice and double of everything.', null, 'sage', 2950000, 300000, 0, 12, '2027-01-01', 31, 5) on conflict (id) do nothing;
insert into public.package_items (package_id, name, quantity, unit, sort_order) values
  ('00000000-0000-4000-8000-000000000210', 'Rice (25kg bag)', 2, 'bags', 1),
  ('00000000-0000-4000-8000-000000000210', 'Groundnut oil', 6, 'litres', 2),
  ('00000000-0000-4000-8000-000000000210', 'Palm oil', 6, 'litres', 3),
  ('00000000-0000-4000-8000-000000000210', 'Indomie noodles (70g)', 2, 'cartons', 4),
  ('00000000-0000-4000-8000-000000000210', 'Sachet tomatoes', 2, 'cartons', 5),
  ('00000000-0000-4000-8000-000000000210', 'Spaghetti', 2, 'cartons', 6),
  ('00000000-0000-4000-8000-000000000210', 'Knorr cubes', 2, 'packs', 7),
  ('00000000-0000-4000-8000-000000000210', 'Maggi cubes', 2, 'packs', 8),
  ('00000000-0000-4000-8000-000000000210', 'Salt', 4, 'packs', 9),
  ('00000000-0000-4000-8000-000000000210', 'Dano milk (350g)', 2, 'packs', 10),
  ('00000000-0000-4000-8000-000000000210', 'Milo (400g)', 2, 'packs', 11),
  ('00000000-0000-4000-8000-000000000210', 'Three Crowns milk', 1, 'packs', 12),
  ('00000000-0000-4000-8000-000000000210', 'Cornflakes', 2, 'packs', 13),
  ('00000000-0000-4000-8000-000000000210', 'Sugar', 2, 'packs', 14),
  ('00000000-0000-4000-8000-000000000210', 'Checkers custard', 4, 'kg', 15),
  ('00000000-0000-4000-8000-000000000210', 'Onions', 1, 'included', 16),
  ('00000000-0000-4000-8000-000000000210', 'Sardines', 8, 'tins', 17),
  ('00000000-0000-4000-8000-000000000210', 'Butter (small)', 2, '', 18),
  ('00000000-0000-4000-8000-000000000210', 'Spices', 1, 'included', 19),
  ('00000000-0000-4000-8000-000000000210', 'Yam', 6, 'tubers', 20),
  ('00000000-0000-4000-8000-000000000210', 'Soda', 2, 'packs', 21);

insert into public.packages (id, cycle_year, slug, name, tagline, badge, theme, monthly_amount_kobo, registration_fee_kobo, savings_return_kobo, duration_months, start_month, due_day, sort_order) values ('00000000-0000-4000-8000-000000000205', 2027, 'gold', 'Gold', 'Our most loved family package, with yam, fish and breakfast.', 'Most popular', 'honey', 2250000, 300000, 0, 12, '2027-01-01', 31, 6) on conflict (id) do nothing;
insert into public.package_items (package_id, name, quantity, unit, sort_order) values
  ('00000000-0000-4000-8000-000000000205', 'Rice (50kg bag)', 1, 'bags', 1),
  ('00000000-0000-4000-8000-000000000205', 'Groundnut oil', 5, 'litres', 2),
  ('00000000-0000-4000-8000-000000000205', 'Palm oil', 5, 'litres', 3),
  ('00000000-0000-4000-8000-000000000205', 'Crayfish', 0.5, 'custard rubbers', 4),
  ('00000000-0000-4000-8000-000000000205', 'Stockfish', 1, 'included', 5),
  ('00000000-0000-4000-8000-000000000205', 'Yam', 5, 'tubers', 6),
  ('00000000-0000-4000-8000-000000000205', 'Indomie noodles (70g)', 1, 'cartons', 7),
  ('00000000-0000-4000-8000-000000000205', 'Sachet tomatoes', 1, 'cartons', 8),
  ('00000000-0000-4000-8000-000000000205', 'Spaghetti', 1, 'cartons', 9),
  ('00000000-0000-4000-8000-000000000205', 'Maggi cubes', 1, 'packs', 10),
  ('00000000-0000-4000-8000-000000000205', 'Knorr cubes', 2, 'packs', 11),
  ('00000000-0000-4000-8000-000000000205', 'Salt (big)', 2, 'packs', 12),
  ('00000000-0000-4000-8000-000000000205', 'Dano milk (350g)', 1, 'packs', 13),
  ('00000000-0000-4000-8000-000000000205', 'Milo (400g)', 1, 'packs', 14),
  ('00000000-0000-4000-8000-000000000205', 'Checkers custard', 2, 'kg', 15),
  ('00000000-0000-4000-8000-000000000205', 'Sardines', 5, 'tins', 16),
  ('00000000-0000-4000-8000-000000000205', 'Butter (medium)', 1, '', 17),
  ('00000000-0000-4000-8000-000000000205', 'Liquid milk', 10, '', 18),
  ('00000000-0000-4000-8000-000000000205', 'Cornflakes', 1, 'packs', 19),
  ('00000000-0000-4000-8000-000000000205', 'Sugar', 1, 'packs', 20),
  ('00000000-0000-4000-8000-000000000205', 'Spices', 1, 'included', 21),
  ('00000000-0000-4000-8000-000000000205', 'Onions', 1, 'included', 22),
  ('00000000-0000-4000-8000-000000000205', 'Soda', 1, 'cartons', 23);

insert into public.packages (id, cycle_year, slug, name, tagline, badge, theme, monthly_amount_kobo, registration_fee_kobo, savings_return_kobo, duration_months, start_month, due_day, sort_order) values ('00000000-0000-4000-8000-000000000206', 2027, 'platinum', 'Platinum', 'A generous kitchen for bigger homes, with a carton of milk and malt.', null, 'blush', 2650000, 300000, 0, 12, '2027-01-01', 31, 7) on conflict (id) do nothing;
insert into public.package_items (package_id, name, quantity, unit, sort_order) values
  ('00000000-0000-4000-8000-000000000206', 'Rice (50kg bag)', 1, 'bags', 1),
  ('00000000-0000-4000-8000-000000000206', 'Groundnut oil', 5, 'litres', 2),
  ('00000000-0000-4000-8000-000000000206', 'Palm oil', 5, 'litres', 3),
  ('00000000-0000-4000-8000-000000000206', 'Crayfish', 1, 'custard rubbers', 4),
  ('00000000-0000-4000-8000-000000000206', 'Stockfish', 1, 'included', 5),
  ('00000000-0000-4000-8000-000000000206', 'Yam', 5, 'tubers', 6),
  ('00000000-0000-4000-8000-000000000206', 'Indomie noodles (70g)', 2, 'cartons', 7),
  ('00000000-0000-4000-8000-000000000206', 'Sachet tomatoes', 1, 'cartons', 8),
  ('00000000-0000-4000-8000-000000000206', 'Spaghetti', 1, 'cartons', 9),
  ('00000000-0000-4000-8000-000000000206', 'Knorr cubes', 2, 'packs', 10),
  ('00000000-0000-4000-8000-000000000206', 'Maggi cubes', 3, 'packs', 11),
  ('00000000-0000-4000-8000-000000000206', 'Salt (big)', 2, 'packs', 12),
  ('00000000-0000-4000-8000-000000000206', 'Onions', 1, 'included', 13),
  ('00000000-0000-4000-8000-000000000206', 'Three Crowns milk (carton of 24)', 1, 'cartons', 14),
  ('00000000-0000-4000-8000-000000000206', 'Sardines', 5, 'tins', 15),
  ('00000000-0000-4000-8000-000000000206', 'Dano milk (350g)', 1, 'packs', 16),
  ('00000000-0000-4000-8000-000000000206', 'Milo (400g)', 1, 'packs', 17),
  ('00000000-0000-4000-8000-000000000206', 'Checkers custard', 2, 'kg', 18),
  ('00000000-0000-4000-8000-000000000206', 'Spices', 1, 'included', 19),
  ('00000000-0000-4000-8000-000000000206', 'Sugar', 1, 'packs', 20),
  ('00000000-0000-4000-8000-000000000206', 'Cornflakes', 1, 'packs', 21),
  ('00000000-0000-4000-8000-000000000206', 'Butter (big)', 1, '', 22),
  ('00000000-0000-4000-8000-000000000206', 'Malt', 1, 'cartons', 23);

insert into public.packages (id, cycle_year, slug, name, tagline, badge, theme, monthly_amount_kobo, registration_fee_kobo, savings_return_kobo, duration_months, start_month, due_day, sort_order) values ('00000000-0000-4000-8000-000000000207', 2027, 'diamond', 'Diamond', 'The complete festive kitchen, from rice and beans to soup.', null, 'forest', 3550000, 300000, 5000000, 12, '2027-01-01', 31, 8) on conflict (id) do nothing;
insert into public.package_items (package_id, name, quantity, unit, sort_order) values
  ('00000000-0000-4000-8000-000000000207', 'Rice (50kg bag)', 1, 'bags', 1),
  ('00000000-0000-4000-8000-000000000207', 'Beans (10kg bag)', 1, 'bags', 2),
  ('00000000-0000-4000-8000-000000000207', 'Yam', 5, 'tubers', 3),
  ('00000000-0000-4000-8000-000000000207', 'Plantain', 1, 'bunches', 4),
  ('00000000-0000-4000-8000-000000000207', 'Dry fish', 1, 'included', 5),
  ('00000000-0000-4000-8000-000000000207', 'Stockfish', 1, 'included', 6),
  ('00000000-0000-4000-8000-000000000207', 'Crayfish', 1, 'custard rubbers', 7),
  ('00000000-0000-4000-8000-000000000207', 'Groundnut oil', 5, 'litres', 8),
  ('00000000-0000-4000-8000-000000000207', 'Palm oil', 5, 'litres', 9),
  ('00000000-0000-4000-8000-000000000207', 'Indomie noodles (70g)', 2, 'cartons', 10),
  ('00000000-0000-4000-8000-000000000207', 'Sachet tomatoes', 1, 'cartons', 11),
  ('00000000-0000-4000-8000-000000000207', 'Spaghetti', 1, 'cartons', 12),
  ('00000000-0000-4000-8000-000000000207', 'Knorr cubes', 2, 'packs', 13),
  ('00000000-0000-4000-8000-000000000207', 'Maggi cubes', 3, 'packs', 14),
  ('00000000-0000-4000-8000-000000000207', 'Salt (big)', 2, 'packs', 15),
  ('00000000-0000-4000-8000-000000000207', 'Spices', 1, 'included', 16),
  ('00000000-0000-4000-8000-000000000207', 'Onions', 1, 'included', 17),
  ('00000000-0000-4000-8000-000000000207', 'Sardines', 10, 'tins', 18),
  ('00000000-0000-4000-8000-000000000207', 'Three Crowns milk', 1, 'packs', 19),
  ('00000000-0000-4000-8000-000000000207', 'Dano milk (350g)', 1, 'packs', 20),
  ('00000000-0000-4000-8000-000000000207', 'Milo (800g)', 1, 'packs', 21),
  ('00000000-0000-4000-8000-000000000207', 'Cornflakes', 1, 'packs', 22),
  ('00000000-0000-4000-8000-000000000207', 'Checkers custard', 2, 'kg', 23),
  ('00000000-0000-4000-8000-000000000207', 'Sugar', 1, 'packs', 24),
  ('00000000-0000-4000-8000-000000000207', 'Corned beef', 3, 'tins', 25),
  ('00000000-0000-4000-8000-000000000207', 'Butter (big)', 1, '', 26),
  ('00000000-0000-4000-8000-000000000207', 'Malt', 1, 'cartons', 27);

insert into public.packages (id, cycle_year, slug, name, tagline, badge, theme, monthly_amount_kobo, registration_fee_kobo, savings_return_kobo, duration_months, start_month, due_day, sort_order) values ('00000000-0000-4000-8000-000000000208', 2027, 'diamond-pro', 'Diamond Pro', 'More of the Diamond kitchen, with ₦100,000 back at the end.', 'Best value', 'forest', 4250000, 300000, 10000000, 12, '2027-01-01', 31, 9) on conflict (id) do nothing;
insert into public.package_items (package_id, name, quantity, unit, sort_order) values
  ('00000000-0000-4000-8000-000000000208', 'Rice (50kg bag)', 1, 'bags', 1),
  ('00000000-0000-4000-8000-000000000208', 'Beans (10kg bag)', 1, 'bags', 2),
  ('00000000-0000-4000-8000-000000000208', 'Yam', 5, 'tubers', 3),
  ('00000000-0000-4000-8000-000000000208', 'Plantain', 1, 'bunches', 4),
  ('00000000-0000-4000-8000-000000000208', 'Dry fish', 1, 'included', 5),
  ('00000000-0000-4000-8000-000000000208', 'Stockfish', 1, 'included', 6),
  ('00000000-0000-4000-8000-000000000208', 'Crayfish', 1, 'custard rubbers', 7),
  ('00000000-0000-4000-8000-000000000208', 'Groundnut oil', 6, 'litres', 8),
  ('00000000-0000-4000-8000-000000000208', 'Palm oil', 5, 'litres', 9),
  ('00000000-0000-4000-8000-000000000208', 'Indomie noodles (70g, onion)', 1, 'cartons', 10),
  ('00000000-0000-4000-8000-000000000208', 'Indomie noodles (70g, chicken)', 1, 'cartons', 11),
  ('00000000-0000-4000-8000-000000000208', 'Sachet tomatoes', 1, 'cartons', 12),
  ('00000000-0000-4000-8000-000000000208', 'Spaghetti', 1, 'cartons', 13),
  ('00000000-0000-4000-8000-000000000208', 'Knorr cubes', 3, 'packs', 14),
  ('00000000-0000-4000-8000-000000000208', 'Maggi cubes', 3, 'packs', 15),
  ('00000000-0000-4000-8000-000000000208', 'Salt (big)', 2, 'packs', 16),
  ('00000000-0000-4000-8000-000000000208', 'Spices', 1, 'included', 17),
  ('00000000-0000-4000-8000-000000000208', 'Onions', 0.5, 'custard rubbers', 18),
  ('00000000-0000-4000-8000-000000000208', 'Sardines', 10, 'tins', 19),
  ('00000000-0000-4000-8000-000000000208', 'Dano milk (350g)', 1, 'packs', 20),
  ('00000000-0000-4000-8000-000000000208', 'Three Crowns milk', 1, 'packs', 21),
  ('00000000-0000-4000-8000-000000000208', 'Milo (800g)', 1, 'packs', 22),
  ('00000000-0000-4000-8000-000000000208', 'Cornflakes', 1, 'packs', 23),
  ('00000000-0000-4000-8000-000000000208', 'Checkers custard', 2, 'kg', 24),
  ('00000000-0000-4000-8000-000000000208', 'Sugar', 1, 'packs', 25),
  ('00000000-0000-4000-8000-000000000208', 'Butter (big)', 1, '', 26),
  ('00000000-0000-4000-8000-000000000208', 'Corned beef', 4, 'tins', 27),
  ('00000000-0000-4000-8000-000000000208', 'Malt', 1, 'cartons', 28);

insert into public.packages (id, cycle_year, slug, name, tagline, badge, theme, monthly_amount_kobo, registration_fee_kobo, savings_return_kobo, duration_months, start_month, due_day, sort_order) values ('00000000-0000-4000-8000-000000000209', 2027, 'diamond-promax', 'Diamond Promax', 'Our grandest package: two bags of rice, a live goat and the works.', 'Premium', 'ink', 6550000, 300000, 20000000, 12, '2027-01-01', 31, 10) on conflict (id) do nothing;
insert into public.package_items (package_id, name, quantity, unit, sort_order) values
  ('00000000-0000-4000-8000-000000000209', 'Rice (50kg bag)', 1, 'bags', 1),
  ('00000000-0000-4000-8000-000000000209', 'Rice (10kg bag)', 1, 'bags', 2),
  ('00000000-0000-4000-8000-000000000209', 'Beans (10kg bag)', 1, 'bags', 3),
  ('00000000-0000-4000-8000-000000000209', 'Yam', 7, 'tubers', 4),
  ('00000000-0000-4000-8000-000000000209', 'Plantain', 1, 'bunches', 5),
  ('00000000-0000-4000-8000-000000000209', 'Dry fish', 1, 'included', 6),
  ('00000000-0000-4000-8000-000000000209', 'Stockfish', 1, 'included', 7),
  ('00000000-0000-4000-8000-000000000209', 'Live goat (₦100,000 savings)', 1, '', 8),
  ('00000000-0000-4000-8000-000000000209', 'Groundnut oil', 3, 'litres', 9),
  ('00000000-0000-4000-8000-000000000209', 'Palm oil', 5, 'litres', 10),
  ('00000000-0000-4000-8000-000000000209', 'Crayfish', 1, 'custard rubbers', 11),
  ('00000000-0000-4000-8000-000000000209', 'Indomie noodles (70g, onion)', 1, 'cartons', 12),
  ('00000000-0000-4000-8000-000000000209', 'Indomie noodles (70g, chicken)', 1, 'cartons', 13),
  ('00000000-0000-4000-8000-000000000209', 'Sachet tomatoes', 2, 'cartons', 14),
  ('00000000-0000-4000-8000-000000000209', 'Spaghetti', 1, 'cartons', 15),
  ('00000000-0000-4000-8000-000000000209', 'Knorr cubes', 3, 'packs', 16),
  ('00000000-0000-4000-8000-000000000209', 'Maggi cubes', 3, 'packs', 17),
  ('00000000-0000-4000-8000-000000000209', 'Salt (big)', 4, 'packs', 18),
  ('00000000-0000-4000-8000-000000000209', 'Spices', 1, 'included', 19),
  ('00000000-0000-4000-8000-000000000209', 'Onions', 1, 'custard rubbers', 20),
  ('00000000-0000-4000-8000-000000000209', 'Semovita', 5, 'kg', 21),
  ('00000000-0000-4000-8000-000000000209', 'Sardines', 15, 'tins', 22),
  ('00000000-0000-4000-8000-000000000209', 'Corned beef', 1, 'included', 23),
  ('00000000-0000-4000-8000-000000000209', 'Three Crowns milk', 1, 'included', 24),
  ('00000000-0000-4000-8000-000000000209', 'Dano milk (350g)', 2, 'packs', 25),
  ('00000000-0000-4000-8000-000000000209', 'Milo (400g)', 2, 'packs', 26),
  ('00000000-0000-4000-8000-000000000209', 'Cornflakes', 2, 'packs', 27),
  ('00000000-0000-4000-8000-000000000209', 'Checkers custard', 2, 'kg', 28),
  ('00000000-0000-4000-8000-000000000209', 'Sugar', 2, 'packs', 29),
  ('00000000-0000-4000-8000-000000000209', 'Butter (big)', 1, '', 30),
  ('00000000-0000-4000-8000-000000000209', 'Malt', 1, 'cartons', 31);

-- The terms and conditions and contact details are set by migration
-- 20261206000200 and edited in Admin → Settings, so running this seed again
-- never overwrites them.
update public.app_settings set
  business_name = 'Luxuriate Foodstuff',
  reminder_days_before = 3,
  late_grace_days = 7
where id = 1;
