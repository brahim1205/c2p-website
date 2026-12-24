interface Props {
  answeredCount: number;
  totalQuestions: number;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function ConfirmModal({ answeredCount, totalQuestions, onCancel, onConfirm }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div role="dialog" aria-modal="true" aria-labelledby="quiz-confirm-title" className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 bg-amber-100 rounded-full flex items-center justify-center">
            <i className="ri-alert-line text-amber-600 text-lg" aria-hidden="true"></i>
          </div>
          <h3 id="quiz-confirm-title" className="text-lg font-semibold text-gray-900">Confirmer la soumission</h3>
        </div>
        <p className="text-sm text-gray-600 mb-2">
          Vous avez répondu à <strong className="text-gray-900">{answeredCount}/{totalQuestions}</strong> questions.
        </p>
        <p className="text-sm text-gray-500 mb-6">
          Une fois soumis, vous ne pourrez plus modifier vos réponses. Êtes-vous sûr de vouloir continuer ?
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors cursor-pointer"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 px-4 py-2.5 bg-teal-600 text-white rounded-lg text-sm font-medium hover:bg-teal-700 transition-colors cursor-pointer"
          >
            Confirmer
          </button>
        </div>
      </div>
    </div>
  );
}