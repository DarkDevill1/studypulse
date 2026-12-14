/**
 * Generates a realistic, localized university semester sample dataset
 * so any student can explore every StudyPulse feature from minute one.
 */

import { addDays, generateId, nowTimeStr, toDateStr } from './utils.js';
import { DEFAULT_AVAILABILITY, generateStudyPlan } from './planner.js';
import { getDefaultGradingScale } from './gpa.js';

export function buildSampleSemester(lang = 'en', todayStr = toDateStr()) {
  const isAr = lang === 'ar';
  const nowIso = new Date().toISOString();

  const c1 = generateId('crs');
  const c2 = generateId('crs');
  const c3 = generateId('crs');
  const c4 = generateId('crs');

  const courses = isAr
    ? [
        { id: c1, code: 'CS201', name: 'تراكيب البيانات والخوارزميات', instructor: 'د. طارق المنصور', room: 'قاعة B-204', credits: 4, color: '#4F46E5', difficulty: 5, targetAttendance: 75, currentGrade: 'A-', createdAt: nowIso, updatedAt: nowIso },
        { id: c2, code: 'MATH210', name: 'الجبر الخطي', instructor: 'د. سلمى الحربي', room: 'قاعة A-112', credits: 3, color: '#0D9488', difficulty: 4, targetAttendance: 75, currentGrade: 'B+', createdAt: nowIso, updatedAt: nowIso },
        { id: c3, code: 'EE205', name: 'تصميم المنطق الرقمي', instructor: 'د. كريم ناصر', room: 'مختبر C-301', credits: 3, color: '#E11D48', difficulty: 4, targetAttendance: 80, currentGrade: 'A', createdAt: nowIso, updatedAt: nowIso },
        { id: c4, code: 'ENG202', name: 'الكتابة التقنية والبحث', instructor: 'أ. نورة العلي', room: 'قاعة H-105', credits: 2, color: '#D97706', difficulty: 2, targetAttendance: 75, currentGrade: 'A+', createdAt: nowIso, updatedAt: nowIso },
      ]
    : [
        { id: c1, code: 'CS201', name: 'Data Structures & Algorithms', instructor: 'Dr. Elena Vance', room: 'Hall B-204', credits: 4, color: '#4F46E5', difficulty: 5, targetAttendance: 75, currentGrade: 'A-', createdAt: nowIso, updatedAt: nowIso },
        { id: c2, code: 'MATH210', name: 'Linear Algebra', instructor: 'Prof. Omar Haddad', room: 'Room A-112', credits: 3, color: '#0D9488', difficulty: 4, targetAttendance: 75, currentGrade: 'B+', createdAt: nowIso, updatedAt: nowIso },
        { id: c3, code: 'EE205', name: 'Digital Logic Design', instructor: 'Dr. Maya Lin', room: 'Lab C-301', credits: 3, color: '#E11D48', difficulty: 4, targetAttendance: 80, currentGrade: 'A', createdAt: nowIso, updatedAt: nowIso },
        { id: c4, code: 'ENG202', name: 'Technical Writing', instructor: 'Ms. Claire Brooks', room: 'Hall H-105', credits: 2, color: '#D97706', difficulty: 2, targetAttendance: 75, currentGrade: 'A+', createdAt: nowIso, updatedAt: nowIso },
      ];

  const timetable = [
    { id: generateId('tt'), courseId: c1, dayOfWeek: 0, startTime: '09:00', endTime: '10:30', type: 'lecture', room: courses[0].room, notes: '' },
    { id: generateId('tt'), courseId: c1, dayOfWeek: 2, startTime: '09:00', endTime: '10:30', type: 'lecture', room: courses[0].room, notes: '' },
    { id: generateId('tt'), courseId: c1, dayOfWeek: 4, startTime: '11:00', endTime: '12:30', type: 'lab', room: 'Lab CS-1', notes: '' },
    { id: generateId('tt'), courseId: c2, dayOfWeek: 1, startTime: '10:00', endTime: '11:30', type: 'lecture', room: courses[1].room, notes: '' },
    { id: generateId('tt'), courseId: c2, dayOfWeek: 3, startTime: '10:00', endTime: '11:30', type: 'lecture', room: courses[1].room, notes: '' },
    { id: generateId('tt'), courseId: c3, dayOfWeek: 0, startTime: '12:00', endTime: '13:30', type: 'lecture', room: courses[2].room, notes: '' },
    { id: generateId('tt'), courseId: c3, dayOfWeek: 2, startTime: '13:00', endTime: '14:30', type: 'lab', room: courses[2].room, notes: '' },
    { id: generateId('tt'), courseId: c4, dayOfWeek: 1, startTime: '13:00', endTime: '14:15', type: 'tutorial', room: courses[3].room, notes: '' },
    { id: generateId('tt'), courseId: c4, dayOfWeek: 4, startTime: '09:30', endTime: '10:45', type: 'lecture', room: courses[3].room, notes: '' },
  ];

  const t1 = generateId('tsk');
  const t2 = generateId('tsk');
  const t3 = generateId('tsk');
  const t4 = generateId('tsk');
  const t5 = generateId('tsk');

  const tasks = isAr
    ? [
        { id: t1, courseId: c1, title: 'اختبار منتصف الفصل: الأشجار والرسوم البيانية', type: 'exam', dueDate: addDays(todayStr, 5), dueTime: '10:00', priority: 'high', difficulty: 5, estimatedHours: 8, completedHours: 2, status: 'in_progress', weight: 30, score: null, maxScore: 100, notes: 'مراجعة AVL وBFS وDFS وDijkstra.', createdAt: nowIso },
        { id: t2, courseId: c2, title: 'ورقة تمارين القيم الذاتية والمتجهات', type: 'assignment', dueDate: addDays(todayStr, 2), dueTime: '23:59', priority: 'high', difficulty: 4, estimatedHours: 3.5, completedHours: 1, status: 'in_progress', weight: 10, score: null, maxScore: 20, notes: 'المسائل 1–12 من الفصل الرابع.', createdAt: nowIso },
        { id: t3, courseId: c3, title: 'مشروع تصميم دائرة عدّاد متزامن', type: 'project', dueDate: addDays(todayStr, 9), dueTime: '18:00', priority: 'medium', difficulty: 4, estimatedHours: 6, completedHours: 1.5, status: 'todo', weight: 20, score: null, maxScore: 100, notes: 'استخدام Flip-Flops ومخطط الحالة.', createdAt: nowIso },
        { id: t4, courseId: c4, title: 'مسودة تقرير البحث التقني', type: 'assignment', dueDate: addDays(todayStr, 4), dueTime: '23:59', priority: 'medium', difficulty: 2, estimatedHours: 2.5, completedHours: 0.5, status: 'todo', weight: 15, score: null, maxScore: 100, notes: '1500 كلمة مع المراجع.', createdAt: nowIso },
        { id: t5, courseId: c2, title: 'اختبار قصير: المصفوفات والمحددات', type: 'quiz', dueDate: addDays(todayStr, -2), dueTime: '11:00', priority: 'medium', difficulty: 3, estimatedHours: 2, completedHours: 2, status: 'done', weight: 10, score: 18, maxScore: 20, notes: 'تم بنجاح!', createdAt: nowIso },
      ]
    : [
        { id: t1, courseId: c1, title: 'Midterm Exam: Trees & Graph Algorithms', type: 'exam', dueDate: addDays(todayStr, 5), dueTime: '10:00', priority: 'high', difficulty: 5, estimatedHours: 8, completedHours: 2, status: 'in_progress', weight: 30, score: null, maxScore: 100, notes: 'Cover AVL rotations, BFS/DFS, and Dijkstra shortest path.', createdAt: nowIso },
        { id: t2, courseId: c2, title: 'Eigenvalues & Eigenvectors Problem Set', type: 'assignment', dueDate: addDays(todayStr, 2), dueTime: '23:59', priority: 'high', difficulty: 4, estimatedHours: 3.5, completedHours: 1, status: 'in_progress', weight: 10, score: null, maxScore: 20, notes: 'Exercises 4.1–4.12; show characteristic polynomial.', createdAt: nowIso },
        { id: t3, courseId: c3, title: 'Synchronous Counter Circuit Lab Project', type: 'project', dueDate: addDays(todayStr, 9), dueTime: '18:00', priority: 'medium', difficulty: 4, estimatedHours: 6, completedHours: 1.5, status: 'todo', weight: 20, score: null, maxScore: 100, notes: 'Design state table using JK flip-flops.', createdAt: nowIso },
        { id: t4, courseId: c4, title: 'Technical Report First Draft', type: 'assignment', dueDate: addDays(todayStr, 4), dueTime: '23:59', priority: 'medium', difficulty: 2, estimatedHours: 2.5, completedHours: 0.5, status: 'todo', weight: 15, score: null, maxScore: 100, notes: '1,500 words with IEEE citations.', createdAt: nowIso },
        { id: t5, courseId: c2, title: 'Quiz 1: Matrices & Determinants', type: 'quiz', dueDate: addDays(todayStr, -2), dueTime: '11:00', priority: 'medium', difficulty: 3, estimatedHours: 2, completedHours: 2, status: 'done', weight: 10, score: 18, maxScore: 20, notes: 'Completed!', createdAt: nowIso },
      ];

  // Include 1 completed session yesterday and 1 missed session yesterday to demonstrate auto-rescheduling!
  const seedSessions = [
    {
      id: generateId('sess'),
      courseId: c1,
      taskId: t1,
      title: tasks[0].title,
      date: addDays(todayStr, -1),
      startTime: '17:00',
      endTime: '17:50',
      durationMinutes: 50,
      status: 'completed',
      autoGenerated: true,
      rescheduledFrom: null,
      actualMinutes: 50,
      createdAt: nowIso,
    },
    {
      id: generateId('sess'),
      courseId: c2,
      taskId: t2,
      title: tasks[1].title,
      date: addDays(todayStr, -1),
      startTime: '19:00',
      endTime: '19:50',
      durationMinutes: 50,
      status: 'planned', // Will be auto-detected as missed and rescheduled!
      autoGenerated: true,
      rescheduledFrom: null,
      actualMinutes: 0,
      createdAt: nowIso,
    },
  ];

  const plan = generateStudyPlan({
    courses,
    tasks,
    timetable,
    existingSessions: seedSessions,
    availability: DEFAULT_AVAILABILITY,
    todayStr,
    nowTimeStr: nowTimeStr(),
  });

  const studySessions = [...plan.keptSessions, ...plan.newSessions];

  const focusLogs = [
    { id: generateId('foc'), courseId: c1, taskId: t1, studySessionId: '', mode: 'pomodoro', plannedMinutes: 50, actualMinutes: 50, completed: true, startedAt: `${addDays(todayStr, -4)}T17:00:00.000Z`, endedAt: `${addDays(todayStr, -4)}T17:50:00.000Z`, note: isAr ? 'مراجعة الأشجار الثنائية' : 'Binary trees review' },
    { id: generateId('foc'), courseId: c2, taskId: t5, studySessionId: '', mode: 'pomodoro', plannedMinutes: 45, actualMinutes: 45, completed: true, startedAt: `${addDays(todayStr, -3)}T18:10:00.000Z`, endedAt: `${addDays(todayStr, -3)}T18:55:00.000Z`, note: isAr ? 'تدريب المحددات' : 'Determinants practice' },
    { id: generateId('foc'), courseId: c3, taskId: t3, studySessionId: '', mode: 'custom', plannedMinutes: 60, actualMinutes: 60, completed: true, startedAt: `${addDays(todayStr, -2)}T16:30:00.000Z`, endedAt: `${addDays(todayStr, -2)}T17:30:00.000Z`, note: isAr ? 'خرائط كارنو' : 'Karnaugh maps' },
    { id: generateId('foc'), courseId: c1, taskId: t1, studySessionId: '', mode: 'pomodoro', plannedMinutes: 50, actualMinutes: 50, completed: true, startedAt: `${addDays(todayStr, -1)}T17:00:00.000Z`, endedAt: `${addDays(todayStr, -1)}T17:50:00.000Z`, note: isAr ? 'خوارزمية ديكسترا' : 'Dijkstra algorithm' },
    { id: generateId('foc'), courseId: c2, taskId: t2, studySessionId: '', mode: 'pomodoro', plannedMinutes: 25, actualMinutes: 25, completed: true, startedAt: `${todayStr}T08:15:00.000Z`, endedAt: `${todayStr}T08:40:00.000Z`, note: isAr ? 'تمارين صباحية' : 'Morning warm-up' },
  ];

  const flashcards = isAr
    ? [
        { id: generateId('fc'), courseId: c1, deckName: 'الخوارزميات', front: 'ما التعقيد الزمني للبحث في شجرة AVL متوازنة؟', back: 'O(log n) في أسوأ حالة لأن ارتفاع الشجرة محفوظ دائماً ضمن O(log n).', tags: ['trees', 'complexity'], easeFactor: 2.5, interval: 0, repetitions: 0, lapses: 0, nextReviewDate: todayStr, lastReviewedAt: null, createdAt: nowIso },
        { id: generateId('fc'), courseId: c1, deckName: 'الخوارزميات', front: 'ما الفرق بين BFS و DFS؟', back: 'BFS يستخدم طابوراً (Queue) ويجد أقصر مسار في الرسوم غير الموزونة؛ DFS يستخدم مكدساً (Stack) أو استدعاءً ذاتياً.', tags: ['graphs'], easeFactor: 2.5, interval: 0, repetitions: 0, lapses: 0, nextReviewDate: todayStr, lastReviewedAt: null, createdAt: nowIso },
        { id: generateId('fc'), courseId: c2, deckName: 'الجبر الخطي', front: 'كيف نحسب القيم الذاتية (Eigenvalues) لمصفوفة A؟', back: 'نحل المعادلة المميزة: det(A - λI) = 0 لإيجاد قيم λ.', tags: ['eigenvalues'], easeFactor: 2.5, interval: 1, repetitions: 1, lapses: 0, nextReviewDate: todayStr, lastReviewedAt: addDays(todayStr, -1), createdAt: nowIso },
        { id: generateId('fc'), courseId: c3, deckName: 'المنطق الرقمي', front: 'اذكر قانونَي دي مورغان (De Morgan).', back: '¬(A ∧ B) = ¬A ∨ ¬B   و   ¬(A ∨ B) = ¬A ∧ ¬B', tags: ['boolean'], easeFactor: 2.6, interval: 22, repetitions: 4, lapses: 0, nextReviewDate: addDays(todayStr, 10), lastReviewedAt: addDays(todayStr, -12), createdAt: nowIso },
      ]
    : [
        { id: generateId('fc'), courseId: c1, deckName: 'Algorithms', front: 'What is the worst-case search complexity of a balanced AVL tree?', back: 'O(log n), because AVL rotations keep the height strictly logarithmic.', tags: ['trees', 'big-o'], easeFactor: 2.5, interval: 0, repetitions: 0, lapses: 0, nextReviewDate: todayStr, lastReviewedAt: null, createdAt: nowIso },
        { id: generateId('fc'), courseId: c1, deckName: 'Algorithms', front: 'When should you prefer BFS over DFS?', back: 'Use BFS (queue) to find the shortest path in unweighted graphs or traverse level-by-level.', tags: ['graphs'], easeFactor: 2.5, interval: 0, repetitions: 0, lapses: 0, nextReviewDate: todayStr, lastReviewedAt: null, createdAt: nowIso },
        { id: generateId('fc'), courseId: c2, deckName: 'Linear Algebra', front: 'How do you find the eigenvalues of a square matrix A?', back: 'Solve the characteristic equation det(A - λI) = 0 for scalar values λ.', tags: ['eigenvalues'], easeFactor: 2.5, interval: 1, repetitions: 1, lapses: 0, nextReviewDate: todayStr, lastReviewedAt: addDays(todayStr, -1), createdAt: nowIso },
        { id: generateId('fc'), courseId: c3, deckName: 'Digital Logic', front: "State De Morgan's two laws.", back: 'NOT(A AND B) = (NOT A) OR (NOT B), and NOT(A OR B) = (NOT A) AND (NOT B).', tags: ['boolean'], easeFactor: 2.6, interval: 22, repetitions: 4, lapses: 0, nextReviewDate: addDays(todayStr, 10), lastReviewedAt: addDays(todayStr, -12), createdAt: nowIso },
      ];

  const notes = isAr
    ? [
        {
          id: generateId('nt'),
          courseId: c1,
          title: 'ملخص خوارزميات الرسوم البيانية',
          content: '# مراجعة الرسوم البيانية\n\n- [x] مراجعة تمثيل **Adjacency List** مقابل Matrix\n- [x] تنفيذ `BFS` لإيجاد أقصر مسار\n- [ ] حل 3 مسائل على **Dijkstra**\n\n> تذكر: Dijkstra لا تعمل مع الأوزان السالبة؛ استخدم Bellman-Ford بدلاً منها.',
          tags: ['midterm', 'graphs'],
          pinned: true,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        {
          id: generateId('nt'),
          courseId: c2,
          title: 'خطوات القيم الذاتية',
          content: '## القيم والمتجهات الذاتية\n\n1. احسب `det(A - λI) = 0`\n2. عوّض بكل قيمة λ لإيجاد المتجه الذاتي في نواة `(A - λI)`\n3. تحقق من الشرط `Av = λv`',
          tags: ['chapter4'],
          pinned: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ]
    : [
        {
          id: generateId('nt'),
          courseId: c1,
          title: 'Graph Algorithms Exam Cheat Sheet',
          content: '# Graph Algorithms Checklist\n\n- [x] Compare **Adjacency List** vs. Matrix space complexity\n- [x] Trace `BFS` shortest path queue order\n- [ ] Solve 3 practice problems on **Dijkstra**\n\n> Remember: Dijkstra fails with negative edge weights — use Bellman-Ford instead.',
          tags: ['midterm', 'graphs'],
          pinned: true,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        {
          id: generateId('nt'),
          courseId: c2,
          title: 'Eigenvalue Problem Solving Steps',
          content: '## Finding Eigenvalues & Eigenvectors\n\n1. Form `det(A - λI) = 0` and solve for λ\n2. For each λ, solve `(A - λI)v = 0` for non-zero eigenvectors\n3. Verify `Av = λv` on a quick check',
          tags: ['chapter4'],
          pinned: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ];

  const attendance = [
    { id: generateId('att'), courseId: c1, date: addDays(todayStr, -12), timetableId: '', status: 'present', note: '' },
    { id: generateId('att'), courseId: c1, date: addDays(todayStr, -9), timetableId: '', status: 'present', note: '' },
    { id: generateId('att'), courseId: c1, date: addDays(todayStr, -5), timetableId: '', status: 'present', note: '' },
    { id: generateId('att'), courseId: c1, date: addDays(todayStr, -2), timetableId: '', status: 'late', note: '' },
    { id: generateId('att'), courseId: c2, date: addDays(todayStr, -10), timetableId: '', status: 'present', note: '' },
    { id: generateId('att'), courseId: c2, date: addDays(todayStr, -6), timetableId: '', status: 'absent', note: '' },
    { id: generateId('att'), courseId: c2, date: addDays(todayStr, -3), timetableId: '', status: 'present', note: '' },
    { id: generateId('att'), courseId: c3, date: addDays(todayStr, -11), timetableId: '', status: 'present', note: '' },
    { id: generateId('att'), courseId: c3, date: addDays(todayStr, -7), timetableId: '', status: 'absent', note: '' },
    { id: generateId('att'), courseId: c3, date: addDays(todayStr, -4), timetableId: '', status: 'absent', note: '' },
    { id: generateId('att'), courseId: c4, date: addDays(todayStr, -8), timetableId: '', status: 'present', note: '' },
    { id: generateId('att'), courseId: c4, date: addDays(todayStr, -1), timetableId: '', status: 'present', note: '' },
  ];

  const settings = [
    { key: 'language', value: lang },
    { key: 'weekStart', value: isAr ? 6 : 0 },
    { key: 'availability', value: DEFAULT_AVAILABILITY },
    { key: 'gradingScale', value: getDefaultGradingScale() },
    { key: 'priorGpa', value: { gpa: 3.45, credits: 36 } },
    { key: 'onboardingDismissed', value: true },
  ];

  return { courses, timetable, tasks, studySessions, focusLogs, flashcards, notes, attendance, settings };
}
