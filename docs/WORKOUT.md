# Workout template

Program: **PPL Hypertrophy — Version 1**, 16 weeks, target 1 RIR, schedule Monday Push / Tuesday Pull / Wednesday Legs A / Thursday Push / Friday Pull / Saturday Legs B / Rest. Push days have 11 prescribed working sets; Pull days have 13; Legs days have 12.

Push A/B: Smith Incline Press 2, Machine Flat Press 2, Lateral Raise 2, Single-Arm Triceps Pushdown 3, Cable Crunch 2.

Pull A/B: Lat Pulldown 2, Chest-Supported Row 2, Single-Arm Lat Pulldown 2, Reverse Pec Deck 2, Barbell Curl 3, Reverse Curl 2.

Legs A: DB Shoulder Press 2, Leg Press 2, Leg Curl 2, Leg Extension 2, DB Shrugs 2, Cable Wrist Curl 2. Legs B: DB Shoulder Press 2, Romanian Deadlift 2, Leg Extension 2, Leg Curl 2, DB Shrugs 2, Cable Wrist Curl 2. The template is data-driven and seed-safe.

### Active workouts on the dashboard

On mobile, switch on **I’m working out** to open the selected workout on the
dashboard, or tap the scheduled workout card to start that split. The picker
shows Push, Pull, Leg A, and Leg B. The
account-scoped IndexedDB draft holds confirmed sets and can be resumed on the
same device. Weight and reps from the latest completed workout for each exercise
are editable suggestions. **Log set** or **Update** confirms the values locally.

**Finish workout** adds the completed session and its sync-queue entry in the
same IndexedDB transaction that removes the draft. Supabase receives the
finished session through the existing atomic save and retry queue. The mobile
logger keeps **Finish workout**, **Resume workout**, and **Discard draft** in
one swipeable footer. At the end of the exercise list, dotted branches connect
**Resume workout** and **Discard draft** to **Finish workout**. Turning off the
workout switch slides the floating footer to **Resume workout** and **Discard draft**.
Finished history is available independently of the draft.
