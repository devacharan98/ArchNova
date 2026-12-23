"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { CtaSection } from "./CtaSection";
import { FeaturedVisualSection } from "./FeaturedVisualSection";
import { Footer } from "./Footer";
import { HeroSection } from "./HeroSection";
import { HowItWorksSection } from "./HowItWorksSection";
import { Navbar } from "./Navbar";
import { PrecisionSection } from "./PrecisionSection";
import { SolutionsSection } from "./SolutionsSection";
import { WorkspaceModal } from "./WorkspaceModal";

export function ArchNovaHome() {
  const router = useRouter();
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"signin" | "get-started">(
    "get-started"
  );

  const openModal = useCallback(
    (mode: "signin" | "get-started") => {
      if (mode === "get-started") {
        router.push("/workspace");
        return;
      }
      setModalMode(mode);
      setModalOpen(true);
    },
    [router]
  );

  const goToWorkspace = useCallback(() => {
    router.push("/workspace");
  }, [router]);

  const closeModal = useCallback(() => {
    setModalOpen(false);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#F1F0EC] text-[#171717]">
      <Navbar onOpenModal={openModal} />

      <main className="flex-1">
        <HeroSection onStartDesigning={goToWorkspace} />
        <PrecisionSection />
        <SolutionsSection />
        <HowItWorksSection />
        <FeaturedVisualSection />
        <CtaSection onStartProject={goToWorkspace} />
      </main>

      <Footer />

      {modalOpen && (
        <WorkspaceModal
          isOpen={modalOpen}
          initialMode={modalMode}
          onClose={closeModal}
        />
      )}
    </div>
  );
}
