-- Replace the exercises table contents with the list below (specific body parts,
-- e.g. back -> lats / upper_back / upper_traps). Rows are overwritten in place so
-- workout_program_exercises.repdb_exercise_id links are kept.

begin;

create temporary table new_exercises (like public.exercises including defaults) on commit drop;

insert into new_exercises (id, name, description, body_part, force, primary_muscles, secondary_muscles) values
  ('incline_dumbbell_press', 'Incline Dumbbell Press', 'Press dumbbells upward while lying on an inclined bench, emphasizing the upper chest.', 'chest', 'push', '{chest}', '{anterior_deltoids,triceps}'),
  ('flat_machine_press', 'Flat Machine Press', 'Press the machine handles forward while seated, emphasizing the chest.', 'chest', 'push', '{chest}', '{anterior_deltoids,triceps}'),
  ('dumbbell_shoulder_press', 'Dumbbell Shoulder Press', 'Press dumbbells overhead from shoulder height while maintaining a stable torso.', 'front_delts', 'push', '{anterior_deltoids}', '{lateral_deltoids,triceps}'),
  ('lateral_raise', 'Lateral Raise', 'Raise the arms outward from the sides to approximately shoulder height.', 'side_delts', 'pull', '{lateral_deltoids}', '{supraspinatus,upper_trapezius}'),
  ('cable_overhead_triceps_extension', 'Cable Overhead Triceps Extension', 'Extend the elbows against cable resistance while positioning the upper arms overhead.', 'triceps', 'push', '{triceps}', '{}'),
  ('triceps_pushdown', 'Triceps Pushdown', 'Extend the elbows downward against cable resistance while keeping the upper arms stationary.', 'triceps', 'push', '{triceps}', '{}'),
  ('chest_supported_row', 'Chest-Supported Row', 'Pull the handles toward the torso while the chest remains supported against a pad.', 'upper_back', 'pull', '{middle_trapezius,rhomboids}', '{latissimus_dorsi,posterior_deltoids,biceps,brachialis}'),
  ('lat_pulldown', 'Lat Pulldown', 'Pull an overhead bar toward the upper chest through shoulder adduction and elbow flexion.', 'lats', 'pull', '{latissimus_dorsi}', '{teres_major,biceps,brachialis,lower_trapezius}'),
  ('close_grip_row', 'Close-Grip Row', 'Pull the cable handle toward the waist while keeping the elbows close to the torso.', 'lats', 'pull', '{latissimus_dorsi}', '{teres_major,rhomboids,middle_trapezius,biceps,brachialis}'),
  ('recline_curl', 'Recline Curl', 'Perform dumbbell curls while seated facing away from a preacher bench, using the pad behind the body to support the upper arms.', 'biceps', 'pull', '{biceps}', '{brachialis,brachioradialis}'),
  ('hammer_curl', 'Hammer Curl', 'Curl the dumbbells using a neutral grip while keeping the upper arms stationary.', 'biceps', 'pull', '{brachialis,brachioradialis}', '{biceps}'),
  ('reverse_pec_deck', 'Reverse Pec Deck', 'Move the machine handles outward and backward through horizontal shoulder abduction.', 'rear_delts', 'pull', '{posterior_deltoids}', '{middle_trapezius,rhomboids}'),
  ('leg_press', 'Leg Press', 'Press the platform away through knee and hip extension while maintaining a stable back position.', 'quads', 'push', '{quadriceps}', '{gluteus_maximus,adductor_magnus}'),
  ('leg_extension', 'Leg Extension', 'Extend the knees against machine resistance while seated.', 'quads', 'push', '{quadriceps}', '{}'),
  ('leg_curl', 'Leg Curl', 'Flex the knees against machine resistance to train the hamstrings.', 'hamstrings', 'pull', '{hamstrings}', '{gastrocnemius}'),
  ('cable_wrist_curl', 'Cable Wrist Curl', 'Flex the wrists against cable resistance while maintaining a supported forearm position.', 'forearms', 'pull', '{wrist_flexors}', '{}'),
  ('machine_crunch', 'Machine Crunch', 'Flex the spine against machine resistance by bringing the rib cage toward the pelvis.', 'abs', 'pull', '{rectus_abdominis}', '{obliques}'),
  ('pec_deck_fly', 'Pec Deck Fly', 'Bring the arms together against machine resistance through horizontal shoulder adduction.', 'chest', 'push', '{chest}', '{anterior_deltoids}'),
  ('dumbbell_shrugs', 'Dumbbell Shrugs', 'Elevate the shoulders vertically while holding dumbbells at the sides.', 'upper_traps', 'pull', '{upper_trapezius}', '{levator_scapulae}'),
  ('stiff_leg_deadlift', 'Stiff-Leg Deadlift', 'Perform a hip hinge with relatively straight knees, lowering the weight while maintaining a controlled spinal position.', 'hamstrings', 'pull', '{hamstrings,gluteus_maximus}', '{erector_spinae,adductor_magnus}');

delete from public.exercises where id not in (select id from new_exercises);

insert into public.exercises (id, name, description, body_part, force, primary_muscles, secondary_muscles)
select id, name, description, body_part, force, primary_muscles, secondary_muscles from new_exercises
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  body_part = excluded.body_part,
  force = excluded.force,
  primary_muscles = excluded.primary_muscles,
  secondary_muscles = excluded.secondary_muscles,
  updated_at = now();

commit;

-- Check: expect 20 exercises, 32 linked program rows, 13 distinct body parts
select
  (select count(*) from public.exercises) as exercises,
  (select count(*) from public.workout_program_exercises p join public.exercises e on e.id = p.repdb_exercise_id) as linked,
  (select count(distinct body_part) from public.exercises) as body_parts;
