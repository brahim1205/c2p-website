import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AutosaveText, ChoiceCard, ListEditor } from './course-studio/StudioFields';
import EvaluationOverview from './evaluations/EvaluationOverview';
import { SubmissionsTable } from './evaluations/EvaluationTables';
import type { Exam, Submission } from './evaluations/evaluationModel';

afterEach(cleanup);

describe('AutosaveText (studio)', () => {
  it('saves the trimmed value on blur, only when it changed', () => {
    const onSave = vi.fn();
    render(<AutosaveText label="Sous-titre du cours" value="Ancien" onSave={onSave} maxLength={120} />);
    const input = screen.getByLabelText('Sous-titre du cours');

    fireEvent.blur(input);
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: '  Nouveau sous-titre  ' } });
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.blur(input);
    expect(onSave).toHaveBeenCalledWith('Nouveau sous-titre');
    expect(screen.getByText(String(120 - '  Nouveau sous-titre  '.length))).toBeTruthy();
  });

  it('renders a textarea for long texts', () => {
    render(<AutosaveText label="Description du cours" value="" onSave={vi.fn()} multiline required />);
    expect(screen.getByLabelText(/Description du cours/).tagName).toBe('TEXTAREA');
  });
});

describe('ListEditor (objectifs)', () => {
  it('shows the minimum number of rows and saves the cleaned list', () => {
    const onSave = vi.fn();
    render(<ListEditor title="Objectifs" description="" items={['Créer un tableau']} placeholders={['Exemple']} minRows={4} onSave={onSave} />);
    const rows = screen.getAllByRole('textbox');
    expect(rows).toHaveLength(4);

    fireEvent.change(rows[2], { target: { value: '  Calculer une marge ' } });
    fireEvent.blur(rows[2]);
    expect(onSave).toHaveBeenLastCalledWith(['Créer un tableau', 'Calculer une marge']);
  });

  it('removes an item immediately', () => {
    const onSave = vi.fn();
    render(<ListEditor title="Prérequis" description="" items={['Ordinateur', 'Internet']} placeholders={['Exemple']} onSave={onSave} />);
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer l’élément 1' }));
    expect(onSave).toHaveBeenCalledWith(['Internet']);
  });
});

describe('ChoiceCard', () => {
  it('exposes its selected state', () => {
    const onSelect = vi.fn();
    render(<ChoiceCard selected={false} onSelect={onSelect} icon="ri-gift-line" title="Gratuit" description="Pour se faire connaître" />);
    const card = screen.getByRole('button', { name: /Gratuit/ });
    expect(card.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(card);
    expect(onSelect).toHaveBeenCalledOnce();
  });
});

describe('évaluations', () => {
  const exams = [
    { id: 1, title: 'Projet hooks', type: 'project', max_grade: 20, avg_grade: 17, participants: 2, submitted: 2 },
    { id: 2, title: 'Quiz S1', type: 'quiz', max_grade: 20, avg_grade: 15, participants: 4, submitted: 2 },
  ] as Exam[];
  const submission = (patch: Partial<Submission>) => ({
    id: 1, exam_id: 1, student_id: 's1', student_name: 'Awa Ndiaye', student_avatar: null,
    submitted_at: '2026-12-20T10:00:00Z', grade: null, feedback: null, status: 'pending', file_name: 'Reponse texte', file_url: 'Mon rendu',
    ...patch,
  }) as Submission;

  it('offers to grade late work that has no grade yet', () => {
    const onGrade = vi.fn();
    const late = submission({ id: 7, status: 'late' });
    render(<SubmissionsTable exams={exams} loading={false} onGrade={onGrade} submissions={[late, submission({ id: 8, status: 'graded', grade: 15, student_name: 'Moussa Fall' })]} />);
    const rows = screen.getAllByRole('row');
    const lateRow = rows.find((row) => row.textContent?.includes('Awa Ndiaye'));
    const gradedRow = rows.find((row) => row.textContent?.includes('Moussa Fall'));
    expect(lateRow?.textContent).toContain('Corriger');
    expect(gradedRow?.textContent).toContain('Modifier');
    fireEvent.click(screen.getByRole('button', { name: 'Corriger' }));
    expect(onGrade).toHaveBeenCalledWith(late);
  });

  it('shows the average and the participation rate', () => {
    render(<EvaluationOverview exams={exams} pendingCount={1} averageGradePercent={80} activeTab="exams" onTabChange={vi.fn()} />);
    expect(screen.getByText('80%')).toBeTruthy();
    expect(screen.getByText('67%')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Soumissions à corriger/ }).textContent).toContain('1');
  });
});
