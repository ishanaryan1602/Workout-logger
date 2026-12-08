-- Display name: "PPL + Upper · Lower" instead of "PPL + Upper/Lower".
update workout_program_versions set name = 'PPL + Upper · Lower' where name = 'PPL + Upper/Lower';

select version, name from workout_program_versions;
