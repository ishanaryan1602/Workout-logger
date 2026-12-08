-- Replace the RepDB catalog with the 20 exercises in the current program, then
-- relink program rows (the delete sets workout_program_exercises.repdb_exercise_id to null).

begin;

delete from public.exercises;

insert into public.exercises (id, name, description, body_part, force, primary_muscles, secondary_muscles) values
  ('incline_dumbbell_press', 'Incline Dumbbell Press', 'Press dumbbells upward while lying on an inclined bench, emphasizing the upper chest.', 'chest', 'push', '{chest}', '{anterior_deltoids,triceps}'),
  ('flat_machine_press', 'Flat Machine Press', 'Press the machine handles forward while seated, emphasizing the chest.', 'chest', 'push', '{chest}', '{anterior_deltoids,triceps}'),
  ('dumbbell_shoulder_press', 'Dumbbell Shoulder Press', 'Press dumbbells overhead from shoulder height while maintaining a stable torso.', 'shoulders', 'push', '{anterior_deltoids}', '{lateral_deltoids,triceps}'),
  ('lateral_raise', 'Lateral Raise', 'Raise the arms outward from the sides to approximately shoulder height.', 'shoulders', 'pull', '{lateral_deltoids}', '{supraspinatus,upper_trapezius}'),
  ('cable_overhead_triceps_extension', 'Cable Overhead Triceps Extension', 'Extend the elbows against cable resistance while positioning the upper arms overhead.', 'upper_arms', 'push', '{triceps}', '{}'),
  ('triceps_pushdown', 'Triceps Pushdown', 'Extend the elbows downward against cable resistance while keeping the upper arms stationary.', 'upper_arms', 'push', '{triceps}', '{}'),
  ('chest_supported_row', 'Chest-Supported Row', 'Pull the handles toward the torso while the chest remains supported against a pad.', 'back', 'pull', '{middle_trapezius,rhomboids}', '{latissimus_dorsi,posterior_deltoids,biceps,brachialis}'),
  ('lat_pulldown', 'Lat Pulldown', 'Pull an overhead bar toward the upper chest through shoulder adduction and elbow flexion.', 'back', 'pull', '{latissimus_dorsi}', '{teres_major,biceps,brachialis,lower_trapezius}'),
  ('close_grip_row', 'Close-Grip Row', 'Pull the cable handle toward the waist while keeping the elbows close to the torso.', 'back', 'pull', '{latissimus_dorsi}', '{teres_major,rhomboids,middle_trapezius,biceps,brachialis}'),
  ('recline_curl', 'Recline Curl', 'Perform dumbbell curls while seated facing away from a preacher bench, using the pad behind the body to support the upper arms.', 'upper_arms', 'pull', '{biceps}', '{brachialis,brachioradialis}'),
  ('hammer_curl', 'Hammer Curl', 'Curl the dumbbells using a neutral grip while keeping the upper arms stationary.', 'upper_arms', 'pull', '{brachialis,brachioradialis}', '{biceps}'),
  ('reverse_pec_deck', 'Reverse Pec Deck', 'Move the machine handles outward and backward through horizontal shoulder abduction.', 'shoulders', 'pull', '{posterior_deltoids}', '{middle_trapezius,rhomboids}'),
  ('leg_press', 'Leg Press', 'Press the platform away through knee and hip extension while maintaining a stable back position.', 'upper_legs', 'push', '{quadriceps}', '{gluteus_maximus,adductor_magnus}'),
  ('leg_extension', 'Leg Extension', 'Extend the knees against machine resistance while seated.', 'upper_legs', 'push', '{quadriceps}', '{}'),
  ('leg_curl', 'Leg Curl', 'Flex the knees against machine resistance to train the hamstrings.', 'upper_legs', 'pull', '{hamstrings}', '{gastrocnemius}'),
  ('cable_wrist_curl', 'Cable Wrist Curl', 'Flex the wrists against cable resistance while maintaining a supported forearm position.', 'forearms', 'pull', '{wrist_flexors}', '{}'),
  ('machine_crunch', 'Machine Crunch', 'Flex the spine against machine resistance by bringing the rib cage toward the pelvis.', 'core', 'pull', '{rectus_abdominis}', '{obliques}'),
  ('pec_deck_fly', 'Pec Deck Fly', 'Bring the arms together against machine resistance through horizontal shoulder adduction.', 'chest', 'push', '{chest}', '{anterior_deltoids}'),
  ('dumbbell_shrugs', 'Dumbbell Shrugs', 'Elevate the shoulders vertically while holding dumbbells at the sides.', 'back', 'pull', '{upper_trapezius}', '{levator_scapulae}'),
  ('stiff_leg_deadlift', 'Stiff-Leg Deadlift', 'Perform a hip hinge with relatively straight knees, lowering the weight while maintaining a controlled spinal position.', 'upper_legs', 'pull', '{hamstrings,gluteus_maximus}', '{erector_spinae,adductor_magnus}');

update public.workout_program_exercises p
set repdb_exercise_id = link.catalog_id
from (values
  ('incline-db-press', 'incline_dumbbell_press'),
  ('machine-flat-press', 'flat_machine_press'),
  ('db-shoulder-press', 'dumbbell_shoulder_press'),
  ('lateral-raise', 'lateral_raise'),
  ('overhead-cable-triceps-extension', 'cable_overhead_triceps_extension'),
  ('lying-triceps-pushdown', 'triceps_pushdown'),
  ('chest-supported-row', 'chest_supported_row'),
  ('wide-grip-lat-pulldown', 'lat_pulldown'),
  ('close-grip-row', 'close_grip_row'),
  ('recline-biceps-curl', 'recline_curl'),
  ('hammer-curl', 'hammer_curl'),
  ('reverse-pec-deck', 'reverse_pec_deck'),
  ('leg-press', 'leg_press'),
  ('leg-extension', 'leg_extension'),
  ('leg-curl', 'leg_curl'),
  ('cable-wrist-curl', 'cable_wrist_curl'),
  ('machine-seated-crunch', 'machine_crunch'),
  ('pec-deck-fly', 'pec_deck_fly'),
  ('db-shrugs', 'dumbbell_shrugs'),
  ('stiff-leg-deadlift', 'stiff_leg_deadlift')
) as link(exercise_id, catalog_id)
where p.exercise_id = link.exercise_id;

commit;

-- Check: expect 20 exercises, 32 program rows, 32 linked
select
  (select count(*) from public.exercises) as exercises,
  (select count(*) from public.workout_program_exercises) as program_rows,
  (select count(repdb_exercise_id) from public.workout_program_exercises) as linked;
