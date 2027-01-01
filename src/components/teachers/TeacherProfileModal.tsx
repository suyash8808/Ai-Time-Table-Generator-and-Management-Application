import { Pencil, Mail, Phone } from 'lucide-react';
import {
  SchoolClass,
  SchoolSettings,
  Subject,
  Teacher,
  TeacherWorkloadSummary,
  TeachingAssignment,
} from '@/src/types';
import { Modal } from '@/src/components/ui/Modal';
import { Button } from '@/src/components/ui/Button';
import { getInitials } from '@/src/utils/formatters';

interface TeacherProfileModalProps {
  open: boolean;
  onClose: () => void;
  teacher: Teacher | null;
  workload?: TeacherWorkloadSummary;
  subjects: Subject[];
  classes: SchoolClass[];
  assignments: TeachingAssignment[];
  settings: SchoolSettings;
  onEdit: (teacher: Teacher) => void;
}

export function TeacherProfileModal({
  open,
  onClose,
  teacher,
  workload,
  subjects,
  classes,
  assignments,
  settings,
  onEdit,
}: TeacherProfileModalProps) {
  if (!teacher) return null;

  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const classById = new Map(classes.map((c) => [c.id, c]));

  const eligibleSubjects = teacher.eligibleSubjectIds
    .map((id) => subjectById.get(id))
    .filter(Boolean) as Subject[];

  const eligibleClasses = teacher.eligibleClassIds
    .map((id) => classById.get(id))
    .filter(Boolean) as SchoolClass[];

  const teacherAssignments = assignments.filter((a) => a.teacherId === teacher.id);
  const assignedPeriods = workload?.assignedPeriods ?? 0;
  const maxPeriods = teacher.maxWeeklyPeriods;
  const pct = maxPeriods > 0 ? Math.min(100, Math.round((assignedPeriods / maxPeriods) * 100)) : 0;
  const isOverloaded = assignedPeriods > maxPeriods;

  const periods = Array.from({ length: settings.periodsPerDay }, (_, i) => i + 1);

  const isSlotUnavailable = (day: string, period: number) => {
    if (teacher.unavailableDays.includes(day as Teacher['unavailableDays'][number])) {
      return true;
    }
    return teacher.availabilityOverrides.some(
      (s) => s.day === day && s.period === period && s.status === 'unavailable'
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={teacher.name}
      description={`${teacher.teacherCode} · ${teacher.department} · ${
        teacher.status === 'active' ? 'Active Faculty' : 'Inactive'
      }`}
      maxWidth="3xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button
            leftIcon={<Pencil className="h-4 w-4" />}
            onClick={() => {
              onClose();
              onEdit(teacher);
            }}
          >
            Edit Profile
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {/* Identity Summary */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div className="flex items-center gap-4">
            <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-slate-900 text-white text-base font-semibold shrink-0">
              {getInitials(teacher.name)}
            </span>
            <div className="space-y-1">
              {teacher.email && (
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <Mail className="h-3.5 w-3.5 text-slate-400" />
                  <span>{teacher.email}</span>
                </div>
              )}
              {teacher.phone && (
                <div className="flex items-center gap-2 text-sm text-slate-600">
                  <Phone className="h-3.5 w-3.5 text-slate-400" />
                  <span className="tabular-nums">{teacher.phone}</span>
                </div>
              )}
            </div>
          </div>

          <div className="sm:text-right min-w-[160px]">
            <p className="text-xs font-medium text-slate-500">Weekly Teaching Load</p>
            <p
              className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                isOverloaded ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {assignedPeriods} / {maxPeriods}
              <span className="ml-1.5 text-xs font-sans font-normal text-slate-500">
                periods
              </span>
            </p>
            <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  isOverloaded ? 'bg-red-600' : pct >= 85 ? 'bg-amber-500' : 'bg-blue-600'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Credentials & Eligibility */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-500">Qualifications</h3>
            <p className="text-sm text-slate-900 leading-relaxed">
              {teacher.qualifications.length > 0
                ? teacher.qualifications.join(' · ')
                : 'None listed'}
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-500">Specializations</h3>
            <p className="text-sm text-slate-900 leading-relaxed">
              {teacher.specializations.length > 0
                ? teacher.specializations.join(' · ')
                : 'None listed'}
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-500">Eligible Subjects</h3>
            <p className="text-sm text-slate-900 leading-relaxed">
              {eligibleSubjects.length > 0
                ? eligibleSubjects.map((s) => `${s.name} (${s.code})`).join(', ')
                : 'No subjects assigned'}
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-500">Eligible Classes</h3>
            <p className="text-sm text-slate-900 leading-relaxed">
              {eligibleClasses.length > 0
                ? eligibleClasses.map((c) => c.name).join(', ')
                : 'No classes assigned'}
            </p>
          </div>
        </div>

        {/* Current Assignments */}
        <div className="space-y-3 pt-5 border-t border-slate-200">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Current Teaching Assignments
            </h3>
            <span className="text-xs text-slate-500 tabular-nums">
              {teacherAssignments.length} mapping(s)
            </span>
          </div>

          {teacherAssignments.length === 0 ? (
            <p className="text-sm text-slate-500 py-3">
              No classes or subjects are currently assigned to {teacher.name}.
            </p>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="py-2 px-3.5 text-xs font-medium text-slate-500">
                      Class & Section
                    </th>
                    <th className="py-2 px-3.5 text-xs font-medium text-slate-500">
                      Subject
                    </th>
                    <th className="py-2 px-3.5 text-xs font-medium text-slate-500 text-right">
                      Periods / Week
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {teacherAssignments.map((asg) => {
                    const cls = classById.get(asg.classId);
                    const sec = cls?.sections.find((s) => s.id === asg.sectionId);
                    const sub = subjectById.get(asg.subjectId);
                    return (
                      <tr key={asg.id}>
                        <td className="py-2.5 px-3.5 font-medium text-slate-900 whitespace-nowrap">
                          {cls?.name ?? 'Class'} – Section {sec?.name ?? '?'}
                        </td>
                        <td className="py-2.5 px-3.5 text-slate-700 whitespace-nowrap">
                          {sub?.name ?? 'Subject'}
                        </td>
                        <td className="py-2.5 px-3.5 font-mono font-medium text-slate-900 text-right tabular-nums">
                          {asg.requiredWeeklyPeriods}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Availability Grid (Read-Only) */}
        <div className="space-y-3 pt-5 border-t border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Weekly Availability Matrix
          </h3>
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="py-2 px-3 text-left font-medium text-slate-600">Day</th>
                  {periods.map((p) => (
                    <th
                      key={p}
                      className="py-2 px-2 text-center font-mono font-medium text-slate-600 tabular-nums"
                    >
                      P{p}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {settings.workingDays.map((day) => (
                  <tr key={day}>
                    <td className="py-2 px-3 font-medium text-slate-800 whitespace-nowrap">
                      {day}
                    </td>
                    {periods.map((p) => {
                      const blocked = isSlotUnavailable(day, p);
                      return (
                        <td key={p} className="py-1.5 px-1 text-center">
                          <span
                            className={`inline-block w-full min-w-[28px] py-1 rounded text-[11px] font-medium ${
                              blocked
                                ? 'bg-red-50 text-red-700 border border-red-200'
                                : 'bg-emerald-50/70 text-emerald-800 border border-emerald-200/70'
                            }`}
                          >
                            {blocked ? 'Off' : 'OK'}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </Modal>
  );
}
