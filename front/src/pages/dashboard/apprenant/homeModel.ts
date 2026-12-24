import { parseDurationSeconds } from '../formateur/course-studio/studioModel';
import type { ApprenantCertificate, ApprenantEnrollment } from '@/lib/apprenantDashboardApi';

/** Only certificates delivered by C2P are documents the learner can download. */
export function issuedCertificates(certificates: ApprenantCertificate[]) {
  return certificates.filter((certificate) => certificate.status === 'issued');
}

/** Courses still to finish, including the ones just enrolled in (0 %), most advanced first. */
export function activeEnrollments(enrollments: ApprenantEnrollment[]) {
  return enrollments
    .filter((enrollment) => Number(enrollment.progress || 0) < 100)
    .sort((left, right) => Number(right.progress || 0) - Number(left.progress || 0));
}

/**
 * Sum of the course durations in whole hours. Durations are free text ("24h", "1h30", "90 min",
 * "6 semaines, 12 h"), so they go through the same parser as the course studio instead of
 * concatenating every digit ("6 semaines, 12 h" used to count as 612 h).
 */
export function estimateTotalHours(enrollments: ApprenantEnrollment[]) {
  const seconds = enrollments.reduce((sum, enrollment) => sum + parseDurationSeconds(enrollment.courses?.duration), 0);
  return Math.round(seconds / 3600);
}

export function computeHomeStats(enrollments: ApprenantEnrollment[], certificates: ApprenantCertificate[]) {
  const progressOf = (enrollment: ApprenantEnrollment) => Number(enrollment.progress || 0);
  return {
    totalEnrolled: enrollments.length,
    activeCount: activeEnrollments(enrollments).length,
    completedCount: enrollments.filter((enrollment) => progressOf(enrollment) >= 100).length,
    averageProgress: enrollments.length
      ? Math.round(enrollments.reduce((sum, enrollment) => sum + progressOf(enrollment), 0) / enrollments.length)
      : 0,
    issuedCount: issuedCertificates(certificates).length,
    totalHours: estimateTotalHours(enrollments),
  };
}
