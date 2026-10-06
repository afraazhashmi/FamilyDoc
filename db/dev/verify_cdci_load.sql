\pset pager off
select source, count(*) from brands group by source order by source;
select (select count(*) from salts) salts,
       (select count(*) from brand_salts) comps,
       (select count(*) from interaction_rules) rules;
select 'orphan brands (no composition)' as check, count(*) from brands b
  where not exists (select 1 from brand_salts bs where bs.brand_id = b.id);
select 'seed brands untouched' as check, count(*) from brands where source = 'seed' and cdci_id is null;
select 'seed compositions' as check, count(*) from brand_salts bs join brands b on b.id = bs.brand_id where b.source = 'seed';
select 'acetaminophen/cholecalciferol/clavulanate salts (expect 0)' as check, count(*) from salts
  where name in ('acetaminophen','cholecalciferol','clavulanate potassium','warfarin sodium','metformin hydrochloride');
select 'curated salts keep their ceiling' as check, count(*) from salts where max_daily_mg is not null;
select 'brands per curated salt (paracetamol/warfarin/metformin)' as check, s.name, count(*) from brand_salts bs join salts s on s.id = bs.salt_id
  where s.name in ('paracetamol','warfarin','metformin') group by s.name order by s.name;
select 'dolo 650' as q, name, source, confidence from brands where normalized_name = 'dolo 650';
select 'azithral 500 variants' as q, normalized_name, dose_form from brands where normalized_name like 'azithral 500%' order by 2;
select 'combiflam' as q, normalized_name, source from brands where normalized_name like 'combiflam%' order by 2 limit 4;
select 'multi-ingredient brands (3+ salts)' as check, count(*) from (select brand_id from brand_salts group by brand_id having count(*) >= 3) t;
select 'null-strength compositions' as check, count(*) from brand_salts where strength_mg is null;
select 'trigram: dolo 65O vs best' as q, normalized_name, round(similarity(normalized_name, 'dolo 65o')::numeric, 2) sim from brands order by similarity(normalized_name, 'dolo 65o') desc limit 3;
select 'llm cap still enforced' as check, count(*) from pg_constraint where conname = 'llm_confidence_capped';
