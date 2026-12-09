import { ConteudoDaRota } from "@/components/layout/ConteudoDaRota";
import { AuthProvider } from "@/hooks/ferramentas/useAuth";
import { MainLayout } from "@/components/ferramentas/layout/MainLayout";

export default function FerrLayout() {
  return (
    <AuthProvider>
      <MainLayout>
        <ConteudoDaRota />
      </MainLayout>
    </AuthProvider>
  );
}
