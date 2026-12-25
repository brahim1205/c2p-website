import type { Dispatch, SetStateAction } from 'react';
import type { ProfileFormData } from './profileTypes';

interface PasswordData {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

interface EditableProfileTabProps {
  formData: ProfileFormData;
  isEditing: boolean;
  onCancelEdit: () => void;
  onFormDataChange: Dispatch<SetStateAction<ProfileFormData>>;
  onSave: () => void;
}

interface ProfileSecurityTabProps {
  passwordData: PasswordData;
  onDeleteAccountRequest: () => void;
  onPasswordChange: () => void;
  onPasswordDataChange: Dispatch<SetStateAction<PasswordData>>;
}

const fieldClassName = 'block w-full px-4 py-3 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-hidden transition-all disabled:bg-gray-50 disabled:text-gray-500';

export function ProfilePersonalTab({
  formData,
  isEditing,
  onCancelEdit,
  onFormDataChange,
  onSave,
}: EditableProfileTabProps) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Prénom</label>
          <input aria-label="Prénom"
            type="text"
            value={formData.firstName}
            onChange={(event) => onFormDataChange({ ...formData, firstName: event.target.value })}
            disabled={!isEditing}
            className={fieldClassName}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Nom</label>
          <input aria-label="Nom"
            type="text"
            value={formData.lastName}
            onChange={(event) => onFormDataChange({ ...formData, lastName: event.target.value })}
            disabled={!isEditing}
            className={fieldClassName}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Email</label>
          <input aria-label="Email"
            type="email"
            value={formData.email}
            onChange={(event) => onFormDataChange({ ...formData, email: event.target.value })}
            disabled={!isEditing}
            className={fieldClassName}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Téléphone</label>
          <input aria-label="Téléphone"
            type="tel"
            value={formData.phone}
            onChange={(event) => onFormDataChange({ ...formData, phone: event.target.value })}
            disabled={!isEditing}
            className={fieldClassName}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Localisation</label>
          <input aria-label="Localisation"
            type="text"
            value={formData.location}
            onChange={(event) => onFormDataChange({ ...formData, location: event.target.value })}
            disabled={!isEditing}
            className={fieldClassName}
          />
        </div>
        <div className="md:col-span-2 xl:col-span-3">
          <label className="block text-sm font-medium text-gray-700 mb-2">Biographie</label>
          <textarea aria-label="Biographie"
            value={formData.bio}
            onChange={(event) => onFormDataChange({ ...formData, bio: event.target.value })}
            disabled={!isEditing}
            rows={4}
            maxLength={500}
            className={`${fieldClassName} resize-none`}
          />
          <p className="text-xs text-gray-500 mt-1">{formData.bio.length}/500 caractères</p>
        </div>
      </div>

      {isEditing && (
        <ProfileSaveActions onCancelEdit={onCancelEdit} onSave={onSave} />
      )}
    </div>
  );
}

export function ProfileProfessionalTab({
  formData,
  isEditing,
  onCancelEdit,
  onFormDataChange,
  onSave,
}: EditableProfileTabProps) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Profession / Titre</label>
          <input aria-label="Profession / Titre"
            type="text"
            value={formData.profession}
            onChange={(event) => onFormDataChange({ ...formData, profession: event.target.value })}
            disabled={!isEditing}
            className={fieldClassName}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Site web</label>
          <input aria-label="Site web"
            type="url"
            value={formData.website}
            onChange={(event) => onFormDataChange({ ...formData, website: event.target.value })}
            disabled={!isEditing}
            className={fieldClassName}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">LinkedIn</label>
          <input aria-label="LinkedIn"
            type="url"
            value={formData.linkedin}
            onChange={(event) => onFormDataChange({ ...formData, linkedin: event.target.value })}
            disabled={!isEditing}
            className={fieldClassName}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">Twitter / X</label>
          <input aria-label="Twitter / X"
            type="url"
            value={formData.twitter}
            onChange={(event) => onFormDataChange({ ...formData, twitter: event.target.value })}
            disabled={!isEditing}
            className={fieldClassName}
          />
        </div>
      </div>

      {isEditing && (
        <ProfileSaveActions onCancelEdit={onCancelEdit} onSave={onSave} />
      )}
    </div>
  );
}

export function ProfileSecurityTab({
  passwordData,
  onDeleteAccountRequest,
  onPasswordChange,
  onPasswordDataChange,
}: ProfileSecurityTabProps) {
  return (
    <div className="space-y-8">
      <div>
        <h3 className="text-lg font-bold text-gray-900 mb-4">Changer le mot de passe</h3>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Mot de passe actuel</label>
            <input aria-label="Mot de passe actuel"
              type="password"
              value={passwordData.currentPassword}
              onChange={(event) => onPasswordDataChange({ ...passwordData, currentPassword: event.target.value })}
              className="block w-full px-4 py-3 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-hidden transition-all"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Nouveau mot de passe</label>
            <input aria-label="Nouveau mot de passe"
              type="password"
              value={passwordData.newPassword}
              onChange={(event) => onPasswordDataChange({ ...passwordData, newPassword: event.target.value })}
              className="block w-full px-4 py-3 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-hidden transition-all"
            />
            <p className="text-xs text-gray-500 mt-1">Minimum 10 caractères avec majuscule, minuscule, chiffre et caractère spécial</p>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Confirmer le nouveau mot de passe</label>
            <input aria-label="Confirmer le nouveau mot de passe"
              type="password"
              value={passwordData.confirmPassword}
              onChange={(event) => onPasswordDataChange({ ...passwordData, confirmPassword: event.target.value })}
              className="block w-full px-4 py-3 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-teal-500 focus:border-transparent outline-hidden transition-all"
            />
          </div>
          <button
            onClick={onPasswordChange}
            className="px-6 py-2 bg-teal-600 text-white text-sm font-medium rounded-lg hover:bg-teal-700 transition-colors whitespace-nowrap cursor-pointer md:col-span-2 xl:col-span-3"
          >
            Mettre à jour le mot de passe
          </button>
        </div>
      </div>

      <div className="border-t border-gray-200 pt-6">
        <div className="rounded-xl border border-teal-100 bg-teal-50/70 p-5">
          <h3 className="text-lg font-bold text-gray-900 mb-2">Réinitialisation sécurisée</h3>
          <p className="text-sm text-gray-600">
            La vérification par code SMS est réservée à la procédure "mot de passe oublié". La connexion normale au dashboard ne demande plus de code supplémentaire.
          </p>
        </div>
      </div>

      <div className="border-t border-gray-200 pt-6">
        <h3 className="text-lg font-bold text-red-600 mb-2">Zone de danger</h3>
        <p className="text-sm text-gray-600 mb-4">
          La suppression de votre compte est irréversible. Toutes vos données seront perdues.
        </p>
        <button
          onClick={onDeleteAccountRequest}
          className="px-6 py-2 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700 transition-colors whitespace-nowrap cursor-pointer"
        >
          Supprimer mon compte
        </button>
      </div>
    </div>
  );
}

function ProfileSaveActions({
  onCancelEdit,
  onSave,
}: Pick<EditableProfileTabProps, 'onCancelEdit' | 'onSave'>) {
  return (
    <div className="flex flex-col sm:flex-row justify-end gap-3">
      <button
        onClick={onCancelEdit}
        className="px-6 py-2 border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 transition-colors whitespace-nowrap cursor-pointer"
      >
        Annuler
      </button>
      <button
        onClick={onSave}
        className="px-6 py-2 bg-teal-600 text-white text-sm font-medium rounded-lg hover:bg-teal-700 transition-colors whitespace-nowrap cursor-pointer"
      >
        Enregistrer
      </button>
    </div>
  );
}
