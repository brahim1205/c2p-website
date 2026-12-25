import type { Conversation } from '@/hooks/useBackendMessaging';
import { buildCallRoom } from './messagesPageModel';

type MessageCallControlsArgs = {
  currentConversation: Conversation | undefined;
  sendMessage: (conversationId: string, content: string) => Promise<void>;
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
};

/** Opens a private meeting room and shares its link in the conversation. */
export function useMessageCallControls({ currentConversation, sendMessage, success, error }: MessageCallControlsArgs) {
  const handleCall = async (type: 'audio' | 'video') => {
    if (!currentConversation) return;
    const room = buildCallRoom(type);
    window.open(room.url, '_blank', 'noopener,noreferrer');
    try {
      await sendMessage(currentConversation.id, room.message);
      success(
        type === 'video' ? 'Salle vidéo ouverte' : 'Salle audio ouverte',
        `Le lien pour vous rejoindre a été envoyé à ${currentConversation.name}.`,
      );
    } catch (callError) {
      console.error(callError);
      error('Lien non envoyé', 'La salle est ouverte, mais votre correspondant n’a pas reçu le lien. Réessayez.');
    }
  };

  return { handleCall };
}
