import { ChatProvider } from "@/components/chat/chat-provider";
import { ChatShell } from "@/components/chat/chat-shell";
import { PlaceSheetProvider } from "@/components/places/place-sheet";

export default function ChatLayout({ children }: LayoutProps<"/">) {
  return (
    <PlaceSheetProvider>
      <ChatProvider>
        <ChatShell>{children}</ChatShell>
      </ChatProvider>
    </PlaceSheetProvider>
  );
}
