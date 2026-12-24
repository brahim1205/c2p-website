// Ce script peut etre passe sur stdin a `node` dans le conteneur backend : les modules sont alors
// resolus depuis /usr/src/app.
const importFromApp = async (specifier, containerPath) => {
  try {
    return await import(specifier);
  } catch {
    return import(`/usr/src/app/node_modules/${containerPath}`);
  }
};
const { PrismaClient } = await importFromApp('@prisma/client', '@prisma/client/default.js');
const { PrismaPg } = await importFromApp('@prisma/adapter-pg', '@prisma/adapter-pg/dist/index.mjs');

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL est requis pour se connecter a la base.');
}
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

const now = new Date().toISOString();
const instructorId = 'usr-formateur';

const courses = [
  {
    id: 'c2p-test-course-devops-video',
    title: 'Test achat - DevOps avec vraie video',
    category: 'informatique',
    program_branch: 'form_actions',
    level: 'intermediate',
    description: 'Formation payante de test avec lecon preview, vraie video MP4, ressources PDF et quiz final.',
    instructor_id: instructorId,
    delivery_mode: 'online',
    modules: 3,
    duration: '2h30',
    price: 1000,
    is_free: false,
    access_type: 'paid',
    promotion_percentage: 0,
    rating: 4.9,
    students_count: 0,
    completion_rate: 0,
    revenue: 0,
    thumbnail: '/images/home/close-up-man-working-computer-chips-optimized.webp',
    status: 'published',
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-course-marketing-docs',
    title: 'Test achat - Marketing terrain complet',
    category: 'communication',
    program_branch: 'form_actions',
    level: 'beginner',
    description: 'Formation payante de test avec contenu texte structure, document telechargeable, classe virtuelle et evaluation.',
    instructor_id: instructorId,
    delivery_mode: 'hybrid',
    modules: 2,
    duration: '1h45',
    price: 500,
    is_free: false,
    access_type: 'paid',
    promotion_percentage: 0,
    rating: 4.8,
    students_count: 0,
    completion_rate: 0,
    revenue: 0,
    thumbnail: '/images/home/photo-editor-using-editing-software-digital-workspace-home-optimized.webp',
    status: 'published',
    created_at: now,
    updated_at: now,
  },
];

const sections = [
  {
    id: 'c2p-test-section-devops-1',
    course_id: 'c2p-test-course-devops-video',
    instructor_id: instructorId,
    title: 'Demarrage et contexte',
    description: 'Comprendre le parcours et preparer son environnement.',
    position: 1,
    status: 'published',
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-section-devops-2',
    course_id: 'c2p-test-course-devops-video',
    instructor_id: instructorId,
    title: 'Video et ressources',
    description: 'Suivre la vraie video et recuperer les supports.',
    position: 2,
    status: 'published',
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-section-devops-3',
    course_id: 'c2p-test-course-devops-video',
    instructor_id: instructorId,
    title: 'Validation',
    description: 'Verifier les acquis avec un quiz court.',
    position: 3,
    status: 'published',
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-section-marketing-1',
    course_id: 'c2p-test-course-marketing-docs',
    instructor_id: instructorId,
    title: 'Strategie terrain',
    description: 'Construire un plan d action commercial simple.',
    position: 1,
    status: 'published',
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-section-marketing-2',
    course_id: 'c2p-test-course-marketing-docs',
    instructor_id: instructorId,
    title: 'Execution et suivi',
    description: 'Suivre les indicateurs et preparer la suite.',
    position: 2,
    status: 'published',
    created_at: now,
    updated_at: now,
  },
];

const lessons = [
  {
    id: 'c2p-test-lesson-devops-preview',
    course_id: 'c2p-test-course-devops-video',
    section_id: 'c2p-test-section-devops-1',
    instructor_id: instructorId,
    title: 'Ce que vous allez tester',
    description: 'Cette lecon est visible avant achat pour presenter le contenu.',
    content: [
      '## Objectif du test',
      'Cette formation sert a verifier le parcours complet : achat, deblocage des lecons, lecture video, telechargement de ressources et quiz.',
      '- Le contenu complet doit rester bloque avant paiement.',
      '- Apres achat, la video MP4 locale doit apparaitre dans l espace apprenant.',
      '- Les documents doivent etre telechargeables.',
      '> Si cette lecon est visible avant achat, c est normal : elle est marquee comme apercu.',
    ].join('\n'),
    type: 'article',
    position: 1,
    duration: '8 min',
    is_preview: true,
    status: 'published',
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-lesson-devops-video',
    course_id: 'c2p-test-course-devops-video',
    section_id: 'c2p-test-section-devops-2',
    instructor_id: instructorId,
    title: 'Lecture de la vraie video formateur',
    description: 'Le lecteur doit charger le fichier MP4 publie par le formateur.',
    content: [
      '## Video principale',
      'Regardez la video puis marquez la lecon comme terminee.',
      'La progression video doit etre memorisee pendant la lecture.',
    ].join('\n'),
    type: 'video',
    position: 1,
    duration: '18 min',
    is_preview: false,
    status: 'published',
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-lesson-devops-resources',
    course_id: 'c2p-test-course-devops-video',
    section_id: 'c2p-test-section-devops-2',
    instructor_id: instructorId,
    title: 'Supports et checklist',
    description: 'Telecharger les supports associes a la formation.',
    content: [
      '## Supports',
      'Utilisez les documents joints pour verifier que les ressources ne sont pas simulees.',
      '- Slides du cours',
      '- Checklist de validation',
    ].join('\n'),
    type: 'pdf',
    position: 2,
    duration: '10 min',
    is_preview: false,
    status: 'published',
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-lesson-devops-quiz',
    course_id: 'c2p-test-course-devops-video',
    section_id: 'c2p-test-section-devops-3',
    instructor_id: instructorId,
    title: 'Quiz final DevOps',
    description: 'Valider que le quiz calcule bien le score et prepare le certificat.',
    content: 'Repondez aux questions pour finaliser le test.',
    type: 'quiz',
    position: 1,
    duration: '7 min',
    is_preview: false,
    status: 'published',
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-lesson-marketing-preview',
    course_id: 'c2p-test-course-marketing-docs',
    section_id: 'c2p-test-section-marketing-1',
    instructor_id: instructorId,
    title: 'Diagnostic marketing initial',
    description: 'Comprendre le contexte avant de payer la formation.',
    content: [
      '## Diagnostic',
      'Cette lecon d apercu montre le type de contenu qui sera disponible apres achat.',
      '- Identifier la cible prioritaire',
      '- Choisir un canal principal',
      '- Mesurer chaque action',
    ].join('\n'),
    type: 'article',
    position: 1,
    duration: '9 min',
    is_preview: true,
    status: 'published',
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-lesson-marketing-doc',
    course_id: 'c2p-test-course-marketing-docs',
    section_id: 'c2p-test-section-marketing-2',
    instructor_id: instructorId,
    title: 'Plan d action et document',
    description: 'Le contenu payant doit afficher le texte et le document reel.',
    content: [
      '## Plan d action',
      'Apres achat, cette partie doit etre accessible dans le dashboard apprenant.',
      '- Definir une offre claire',
      '- Rediger trois messages de prospection',
      '- Suivre le nombre de contacts, reponses et ventes',
      ':::note',
      'Le document joint sert a confirmer le telechargement reel.',
      ':::',
    ].join('\n'),
    type: 'article',
    position: 1,
    duration: '15 min',
    is_preview: false,
    status: 'published',
    created_at: now,
    updated_at: now,
  },
];

const assets = [
  {
    id: 'c2p-test-asset-devops-video',
    lesson_id: 'c2p-test-lesson-devops-video',
    course_id: 'c2p-test-course-devops-video',
    section_id: 'c2p-test-section-devops-2',
    instructor_id: instructorId,
    title: 'Video MP4 C2P - parcours complet',
    asset_type: 'video',
    url: '/videos/c2p-ecosystem.mp4',
    thumbnail_url: '/images/home/close-up-man-working-computer-chips-optimized.webp',
    mime_type: 'video/mp4',
    size_bytes: 18454937,
    position: 1,
    status: 'ready',
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-asset-devops-slides',
    lesson_id: 'c2p-test-lesson-devops-resources',
    course_id: 'c2p-test-course-devops-video',
    section_id: 'c2p-test-section-devops-2',
    instructor_id: instructorId,
    title: 'Slides hooks avances PDF',
    asset_type: 'pdf',
    url: '/c2p-documents/hooks-avances-slides.pdf',
    thumbnail_url: null,
    mime_type: 'application/pdf',
    size_bytes: 943718,
    position: 1,
    status: 'ready',
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-asset-marketing-doc',
    lesson_id: 'c2p-test-lesson-marketing-doc',
    course_id: 'c2p-test-course-marketing-docs',
    section_id: 'c2p-test-section-marketing-2',
    instructor_id: instructorId,
    title: 'Canvas de positionnement PDF',
    asset_type: 'pdf',
    url: '/c2p-documents/canvas-positionnement.pdf',
    thumbnail_url: null,
    mime_type: 'application/pdf',
    size_bytes: 524288,
    position: 1,
    status: 'ready',
    created_at: now,
    updated_at: now,
  },
];

const exams = [
  {
    id: 'c2p-test-exam-devops-final',
    course_id: 'c2p-test-course-devops-video',
    course_name: 'Test achat - DevOps avec vraie video',
    instructor_id: instructorId,
    title: 'Quiz final DevOps test achat',
    type: 'quiz',
    exam_date: null,
    participants: 0,
    submitted: 0,
    avg_grade: null,
    status: 'published',
    max_grade: 20,
    instructions: 'Repondez aux questions apres avoir suivi la video et les ressources.',
    attachments: [],
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-exam-marketing-final',
    course_id: 'c2p-test-course-marketing-docs',
    course_name: 'Test achat - Marketing terrain complet',
    instructor_id: instructorId,
    title: 'Quiz final Marketing test achat',
    type: 'quiz',
    exam_date: null,
    participants: 0,
    submitted: 0,
    avg_grade: null,
    status: 'published',
    max_grade: 20,
    instructions: 'Validez les bases du plan marketing terrain.',
    attachments: [],
    created_at: now,
    updated_at: now,
  },
];

const questions = [
  {
    id: 'c2p-test-question-devops-1',
    exam_id: 'c2p-test-exam-devops-final',
    course_id: 'c2p-test-course-devops-video',
    instructor_id: instructorId,
    prompt: 'Que doit verifier ce cours apres achat ?',
    type: 'single_choice',
    points: 1,
    explanation: 'Le test porte sur le deblocage du contenu reel apres paiement.',
    required: true,
    position: 1,
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-question-devops-2',
    exam_id: 'c2p-test-exam-devops-final',
    course_id: 'c2p-test-course-devops-video',
    instructor_id: instructorId,
    prompt: 'Quel fichier doit etre lu par le lecteur video ?',
    type: 'single_choice',
    points: 1,
    explanation: 'Le lecteur doit utiliser le MP4 local publie comme asset.',
    required: true,
    position: 2,
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-question-marketing-1',
    exam_id: 'c2p-test-exam-marketing-final',
    course_id: 'c2p-test-course-marketing-docs',
    instructor_id: instructorId,
    prompt: 'Quelle est la premiere etape d un plan marketing terrain ?',
    type: 'single_choice',
    points: 1,
    explanation: 'Il faut clarifier la cible avant les actions.',
    required: true,
    position: 1,
    created_at: now,
    updated_at: now,
  },
];

const choices = [
  {
    id: 'c2p-test-choice-devops-1-a',
    question_id: 'c2p-test-question-devops-1',
    exam_id: 'c2p-test-exam-devops-final',
    course_id: 'c2p-test-course-devops-video',
    instructor_id: instructorId,
    label: 'Le deblocage des vrais contenus apres paiement',
    value: 'real-content-after-payment',
    is_correct: true,
    position: 1,
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-choice-devops-1-b',
    question_id: 'c2p-test-question-devops-1',
    exam_id: 'c2p-test-exam-devops-final',
    course_id: 'c2p-test-course-devops-video',
    instructor_id: instructorId,
    label: 'Uniquement l affichage de cartes publiques',
    value: 'public-cards-only',
    is_correct: false,
    position: 2,
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-choice-devops-2-a',
    question_id: 'c2p-test-question-devops-2',
    exam_id: 'c2p-test-exam-devops-final',
    course_id: 'c2p-test-course-devops-video',
    instructor_id: instructorId,
    label: '/videos/c2p-ecosystem.mp4',
    value: 'local-mp4',
    is_correct: true,
    position: 1,
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-choice-devops-2-b',
    question_id: 'c2p-test-question-devops-2',
    exam_id: 'c2p-test-exam-devops-final',
    course_id: 'c2p-test-course-devops-video',
    instructor_id: instructorId,
    label: 'Une video simulee sans fichier',
    value: 'fake-video',
    is_correct: false,
    position: 2,
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-choice-marketing-1-a',
    question_id: 'c2p-test-question-marketing-1',
    exam_id: 'c2p-test-exam-marketing-final',
    course_id: 'c2p-test-course-marketing-docs',
    instructor_id: instructorId,
    label: 'Identifier la cible prioritaire',
    value: 'target',
    is_correct: true,
    position: 1,
    created_at: now,
    updated_at: now,
  },
  {
    id: 'c2p-test-choice-marketing-1-b',
    question_id: 'c2p-test-question-marketing-1',
    exam_id: 'c2p-test-exam-marketing-final',
    course_id: 'c2p-test-course-marketing-docs',
    instructor_id: instructorId,
    label: 'Publier sans mesurer les retours',
    value: 'publish-without-measure',
    is_correct: false,
    position: 2,
    created_at: now,
    updated_at: now,
  },
];

const virtualClasses = [
  {
    id: 'c2p-test-virtual-marketing-1',
    course_id: 'c2p-test-course-marketing-docs',
    course_name: 'Test achat - Marketing terrain complet',
    title: 'Classe virtuelle de test marketing',
    class_date: '2026-07-20',
    class_time: '18:00',
    duration: '45 min',
    students_count: 0,
    max_students: 20,
    provider: 'meet',
    meeting_slug: 'c2p-test-marketing-terrain',
    room_link: 'https://meet.google.com/c2p-test-marketing',
    recording_enabled: true,
    recording_status: 'scheduled',
    recording_url: null,
    status: 'scheduled',
    created_at: now,
    updated_at: now,
  },
];

const rowsByTable = {
  courses,
  course_sections: sections,
  course_lessons: lessons,
  lesson_assets: assets,
  exams,
  quiz_questions: questions,
  quiz_choices: choices,
  virtual_classes: virtualClasses,
};

function appRowKey(table, rowId) {
  return `${table}::${String(rowId)}`;
}

function toDate(value) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function dateValue(value) {
  return toDate(value) ?? new Date();
}

async function upsertAppRows(tx) {
  for (const [table, rows] of Object.entries(rowsByTable)) {
    for (const row of rows) {
      const rowId = String(row.id);
      await tx.appRow.upsert({
        where: { key: appRowKey(table, rowId) },
        update: { data: row },
        create: {
          key: appRowKey(table, rowId),
          table,
          rowId,
          data: row,
        },
      });
    }
  }
}

async function upsertLearningProjection(tx) {
  for (const row of courses) {
    await tx.learningCourse.upsert({
      where: { id: String(row.id) },
      update: {
        title: row.title,
        category: row.category,
        programBranch: row.program_branch,
        level: row.level,
        description: row.description,
        instructorId: row.instructor_id,
        deliveryMode: row.delivery_mode,
        modules: row.modules,
        duration: row.duration,
        price: row.price,
        rating: row.rating,
        studentsCount: row.students_count,
        completionRate: row.completion_rate,
        revenue: row.revenue,
        thumbnail: row.thumbnail,
        status: row.status,
        metadata: row,
        updatedAt: dateValue(row.updated_at),
      },
      create: {
        id: String(row.id),
        title: row.title,
        category: row.category,
        programBranch: row.program_branch,
        level: row.level,
        description: row.description,
        instructorId: row.instructor_id,
        deliveryMode: row.delivery_mode,
        modules: row.modules,
        duration: row.duration,
        price: row.price,
        rating: row.rating,
        studentsCount: row.students_count,
        completionRate: row.completion_rate,
        revenue: row.revenue,
        thumbnail: row.thumbnail,
        status: row.status,
        metadata: row,
        source: 'app_row',
        createdAt: dateValue(row.created_at),
        updatedAt: dateValue(row.updated_at),
      },
    });
  }

  for (const row of sections) {
    await tx.learningCourseSection.upsert({
      where: { id: String(row.id) },
      update: {
        courseId: String(row.course_id),
        instructorId: row.instructor_id,
        title: row.title,
        description: row.description,
        position: row.position,
        status: row.status,
        metadata: row,
        updatedAt: dateValue(row.updated_at),
      },
      create: {
        id: String(row.id),
        courseId: String(row.course_id),
        instructorId: row.instructor_id,
        title: row.title,
        description: row.description,
        position: row.position,
        status: row.status,
        metadata: row,
        source: 'app_row',
        createdAt: dateValue(row.created_at),
        updatedAt: dateValue(row.updated_at),
      },
    });
  }

  for (const row of lessons) {
    await tx.learningCourseLesson.upsert({
      where: { id: String(row.id) },
      update: {
        courseId: String(row.course_id),
        sectionId: String(row.section_id),
        instructorId: row.instructor_id,
        title: row.title,
        description: row.description,
        lessonType: row.type,
        position: row.position,
        duration: row.duration,
        isPreview: row.is_preview,
        status: row.status,
        metadata: row,
        updatedAt: dateValue(row.updated_at),
      },
      create: {
        id: String(row.id),
        courseId: String(row.course_id),
        sectionId: String(row.section_id),
        instructorId: row.instructor_id,
        title: row.title,
        description: row.description,
        lessonType: row.type,
        position: row.position,
        duration: row.duration,
        isPreview: row.is_preview,
        status: row.status,
        metadata: row,
        source: 'app_row',
        createdAt: dateValue(row.created_at),
        updatedAt: dateValue(row.updated_at),
      },
    });
  }

  for (const row of virtualClasses) {
    await tx.learningVirtualClass.upsert({
      where: { id: String(row.id) },
      update: {
        courseId: String(row.course_id),
        title: row.title,
        courseName: row.course_name,
        classDate: row.class_date,
        classTime: row.class_time,
        duration: row.duration,
        studentsCount: row.students_count,
        maxStudents: row.max_students,
        provider: row.provider,
        meetingSlug: row.meeting_slug,
        recordingEnabled: row.recording_enabled,
        recordingStatus: row.recording_status,
        recordingUrl: row.recording_url,
        roomLink: row.room_link,
        status: row.status,
        metadata: row,
        updatedAt: dateValue(row.updated_at),
      },
      create: {
        id: String(row.id),
        courseId: String(row.course_id),
        title: row.title,
        courseName: row.course_name,
        classDate: row.class_date,
        classTime: row.class_time,
        duration: row.duration,
        studentsCount: row.students_count,
        maxStudents: row.max_students,
        provider: row.provider,
        meetingSlug: row.meeting_slug,
        recordingEnabled: row.recording_enabled,
        recordingStatus: row.recording_status,
        recordingUrl: row.recording_url,
        roomLink: row.room_link,
        status: row.status,
        metadata: row,
        source: 'app_row',
        createdAt: dateValue(row.created_at),
        updatedAt: dateValue(row.updated_at),
      },
    });
  }

  for (const row of exams) {
    await tx.learningExam.upsert({
      where: { id: String(row.id) },
      update: {
        courseId: String(row.course_id),
        courseName: row.course_name,
        instructorId: row.instructor_id,
        title: row.title,
        examType: row.type,
        examDate: toDate(row.exam_date),
        participants: row.participants,
        submitted: row.submitted,
        avgGrade: row.avg_grade,
        status: row.status,
        maxGrade: row.max_grade,
        instructions: row.instructions,
        attachments: row.attachments,
        metadata: row,
        updatedAt: dateValue(row.updated_at),
      },
      create: {
        id: String(row.id),
        courseId: String(row.course_id),
        courseName: row.course_name,
        instructorId: row.instructor_id,
        title: row.title,
        examType: row.type,
        examDate: toDate(row.exam_date),
        participants: row.participants,
        submitted: row.submitted,
        avgGrade: row.avg_grade,
        status: row.status,
        maxGrade: row.max_grade,
        instructions: row.instructions,
        attachments: row.attachments,
        metadata: row,
        source: 'app_row',
        createdAt: dateValue(row.created_at),
        updatedAt: dateValue(row.updated_at),
      },
    });
  }

  for (const row of questions) {
    await tx.learningQuizQuestion.upsert({
      where: { id: String(row.id) },
      update: {
        examId: String(row.exam_id),
        courseId: String(row.course_id),
        instructorId: row.instructor_id,
        prompt: row.prompt,
        questionType: row.type,
        points: row.points,
        explanation: row.explanation,
        required: row.required,
        position: row.position,
        metadata: row,
        updatedAt: dateValue(row.updated_at),
      },
      create: {
        id: String(row.id),
        examId: String(row.exam_id),
        courseId: String(row.course_id),
        instructorId: row.instructor_id,
        prompt: row.prompt,
        questionType: row.type,
        points: row.points,
        explanation: row.explanation,
        required: row.required,
        position: row.position,
        metadata: row,
        source: 'app_row',
        createdAt: dateValue(row.created_at),
        updatedAt: dateValue(row.updated_at),
      },
    });
  }

  for (const row of choices) {
    await tx.learningQuizChoice.upsert({
      where: { id: String(row.id) },
      update: {
        questionId: String(row.question_id),
        examId: String(row.exam_id),
        courseId: String(row.course_id),
        instructorId: row.instructor_id,
        label: row.label,
        value: row.value,
        isCorrect: row.is_correct,
        position: row.position,
        metadata: row,
        updatedAt: dateValue(row.updated_at),
      },
      create: {
        id: String(row.id),
        questionId: String(row.question_id),
        examId: String(row.exam_id),
        courseId: String(row.course_id),
        instructorId: row.instructor_id,
        label: row.label,
        value: row.value,
        isCorrect: row.is_correct,
        position: row.position,
        metadata: row,
        source: 'app_row',
        createdAt: dateValue(row.created_at),
        updatedAt: dateValue(row.updated_at),
      },
    });
  }
}

await prisma.$transaction(async (tx) => {
  await upsertAppRows(tx);
  await upsertLearningProjection(tx);
}, {
  maxWait: 10_000,
  timeout: 60_000,
});

console.log(JSON.stringify({
  ok: true,
  courses: courses.map((course) => ({
    id: course.id,
    title: course.title,
    price: course.price,
    detailUrl: `/espace-numerique/formation/${course.id}`,
  })),
  inserted: Object.fromEntries(Object.entries(rowsByTable).map(([table, rows]) => [table, rows.length])),
}, null, 2));

await prisma.$disconnect();
