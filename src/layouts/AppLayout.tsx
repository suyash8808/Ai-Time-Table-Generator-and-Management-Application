import React, { useState } from 'react';
import { NavigationSection } from '@/src/types';
import { AcademicStore } from '@/src/hooks/useAcademicStore';
import { Sidebar } from '@/src/layouts/Sidebar';
import { TopHeader } from '@/src/layouts/TopHeader';

interface AppLayoutProps {
  store: AcademicStore;
  activeSection: NavigationSection;
  onNavigate: (section: NavigationSection) => void;
  children: React.ReactNode;
}

export function AppLayout({
  store,
  activeSection,
  onNavigate,
  children,
}: AppLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen flex bg-[#f5f7fb] text-slate-900">
      <Sidebar
        activeSection={activeSection}
        onSelect={onNavigate}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        schoolName={store.state.settings.schoolName}
        academicYear={store.state.settings.academicYear}
        counts={{
          teachers: store.metrics.totalTeachers,
          subjects: store.metrics.totalSubjects,
          classes: store.metrics.totalClasses,
          assignments: store.metrics.totalAssignments,
          conflicts: store.metrics.errorConflictCount,
        }}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopHeader
          store={store}
          activeSection={activeSection}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNavigate={onNavigate}
        />

        <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7">
          {children}
        </main>
      </div>
    </div>
  );
}
