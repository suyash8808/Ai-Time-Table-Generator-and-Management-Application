import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import JSZip from 'jszip';
import {
  DayOfWeek,
  GeneratedTimetableRecord,
  SchoolClass,
  SchoolSettings,
  Section,
  Subject,
  Teacher,
  TimetableSlot,
} from '@/src/types';
import { computeDailyPeriodWindows } from '@/src/utils/formatters';

export interface TimetableExportContext {
  timetable: GeneratedTimetableRecord;
  settings: SchoolSettings;
  teachers: Teacher[];
  subjects: Subject[];
  classes: SchoolClass[];
}

function sanitizeFilename(raw: string): string {
  return (
    raw
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 64) || 'timetable'
  );
}

function drawDocumentHeader(
  doc: jsPDF,
  settings: SchoolSettings,
  title: string,
  subtitle: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  let textStartX = 14;

  // Brand top accent bar
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 0, pageWidth, 4, 'F');

  // Optional school logo (data URL PNG/JPEG/WebP)
  if (settings.logoDataUrl && settings.logoDataUrl.startsWith('data:image/')) {
    try {
      const format = settings.logoDataUrl.includes('image/png')
        ? 'PNG'
        : settings.logoDataUrl.includes('image/webp')
          ? 'WEBP'
          : 'JPEG';
      doc.addImage(settings.logoDataUrl, format, 14, 9, 14, 14);
      textStartX = 32;
    } catch {
      textStartX = 14;
    }
  }

  const schoolDisplay = settings.schoolName.trim() || 'School Timetable';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(schoolDisplay, textStartX, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const metaParts = [`Academic Year: ${settings.academicYear}`];
  if (settings.schoolAddress?.trim()) metaParts.push(settings.schoolAddress.trim());
  if (settings.schoolPhone?.trim()) metaParts.push(`Tel: ${settings.schoolPhone.trim()}`);
  doc.text(metaParts.join('  •  '), textStartX, 19);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(37, 99, 235);
  doc.text(title, pageWidth - 14, 14, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(subtitle, pageWidth - 14, 19, { align: 'right' });

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(14, 24, pageWidth - 14, 24);

  return 28;
}

function drawDocumentFooters(doc: jsPDF, generatedAtIso: string, label: string): void {
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const formattedDate = new Date(generatedAtIso).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(14, pageHeight - 10, pageWidth - 14, pageHeight - 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`${label}  •  Generated ${formattedDate}`, 14, pageHeight - 6);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - 14, pageHeight - 6, {
      align: 'right',
    });
  }
}

function buildPeriodHeadRow(settings: SchoolSettings, timetable: GeneratedTimetableRecord): string[] {
  const windows = computeDailyPeriodWindows({
    ...settings,
    workingDays: timetable.workingDays,
    periodsPerDay: timetable.periodsPerDay,
  });
  return [
    'Day',
    ...windows.map((w) => `P${w.periodNumber}\n${w.startLabel}–${w.endLabel}`),
  ];
}

function buildClassSectionRows(
  cls: SchoolClass,
  sec: Section,
  ctx: TimetableExportContext
): string[][] {
  const { timetable, subjects, teachers } = ctx;
  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const teacherById = new Map(teachers.map((t) => [t.id, t]));
  const slotMap = new Map<string, TimetableSlot>();
  for (const slot of timetable.slots) {
    if (slot.classId === cls.id && slot.sectionId === sec.id) {
      slotMap.set(`${slot.day}::${slot.period}`, slot);
    }
  }

  return timetable.workingDays.map((day: DayOfWeek) => {
    const row: string[] = [day];
    for (let p = 1; p <= timetable.periodsPerDay; p++) {
      const slot = slotMap.get(`${day}::${p}`);
      if (!slot) {
        row.push('Free');
        continue;
      }
      const sub = subjectById.get(slot.subjectId);
      const tch = teacherById.get(slot.teacherId);
      const labSuffix = sub?.requiresLab ? ' (Lab)' : '';
      row.push(`${sub?.name ?? 'Subject'}${labSuffix}\n${tch?.name ?? 'Teacher'}`);
    }
    return row;
  });
}

function buildTeacherRows(teacher: Teacher, ctx: TimetableExportContext): string[][] {
  const { timetable, subjects, classes } = ctx;
  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const classById = new Map(classes.map((c) => [c.id, c]));
  const slotMap = new Map<string, TimetableSlot>();
  for (const slot of timetable.slots) {
    if (slot.teacherId === teacher.id) {
      slotMap.set(`${slot.day}::${slot.period}`, slot);
    }
  }

  return timetable.workingDays.map((day: DayOfWeek) => {
    const row: string[] = [day];
    for (let p = 1; p <= timetable.periodsPerDay; p++) {
      const slot = slotMap.get(`${day}::${p}`);
      if (!slot) {
        const isUnavail =
          teacher.unavailableDays.includes(day) ||
          teacher.availabilityOverrides.some(
            (o) => o.day === day && o.period === p && o.status === 'unavailable'
          );
        row.push(isUnavail ? 'Unavailable' : 'Free');
        continue;
      }
      const sub = subjectById.get(slot.subjectId);
      const cls = classById.get(slot.classId);
      const sec = cls?.sections.find((s) => s.id === slot.sectionId);
      const room = slot.roomNumber ? ` · ${slot.roomNumber}` : '';
      row.push(`${sub?.name ?? 'Subject'}\n${cls?.name ?? 'Class'} – ${sec?.name ?? '?'}${room}`);
    }
    return row;
  });
}

function renderScheduleTable(
  doc: jsPDF,
  startY: number,
  headRow: string[],
  bodyRows: string[][]
): void {
  const periodCount = headRow.length - 1;
  const usableWidth = doc.internal.pageSize.getWidth() - 28;
  const dayColWidth = 26;
  const periodColWidth = Math.max(20, (usableWidth - dayColWidth) / Math.max(1, periodCount));

  const columnStyles: Record<number, { cellWidth: number; fontStyle?: 'bold'; fillColor?: [number, number, number] }> = {
    0: { cellWidth: dayColWidth, fontStyle: 'bold', fillColor: [248, 250, 252] },
  };
  for (let i = 1; i <= periodCount; i++) {
    columnStyles[i] = { cellWidth: periodColWidth };
  }

  autoTable(doc, {
    startY,
    head: [headRow],
    body: bodyRows,
    margin: { left: 14, right: 14, bottom: 16 },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: periodCount >= 10 ? 6.5 : 7.5,
      cellPadding: 3,
      valign: 'middle',
      halign: 'center',
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
      textColor: [30, 41, 59],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [30, 64, 175],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: periodCount >= 10 ? 6.5 : 7.5,
      halign: 'center',
      valign: 'middle',
    },
    columnStyles,
    didParseCell(data) {
      if (data.section === 'body' && data.column.index > 0) {
        const text = String(data.cell.raw ?? '');
        if (text === 'Free') {
          data.cell.styles.textColor = [148, 163, 184];
        } else if (text === 'Unavailable') {
          data.cell.styles.fillColor = [241, 245, 249];
          data.cell.styles.textColor = [100, 116, 139];
        }
      }
    },
  });
}

function getLastTableY(doc: jsPDF, fallback: number): number {
  const candidate = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable;
  return candidate?.finalY ?? fallback;
}

/**
 * A. Master Timetable PDF (School overview + all sections + teacher workload summary)
 */
export function buildMasterTimetablePdf(ctx: TimetableExportContext): jsPDF {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const { timetable, settings, classes, teachers } = ctx;
  const headRow = buildPeriodHeadRow(settings, timetable);

  // Page 1: Summary sheet
  let y = drawDocumentHeader(
    doc,
    settings,
    'Master School Timetable',
    timetable.weekLabel ?? `Academic Year ${timetable.academicYear}`
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('Schedule Overview', 14, y + 4);

  autoTable(doc, {
    startY: y + 7,
    margin: { left: 14, right: 14 },
    head: [['Metric', 'Value', 'Metric', 'Value']],
    body: [
      [
        'Total Scheduled Periods',
        `${timetable.metrics.totalSlotsScheduled} / ${timetable.metrics.totalRequiredPeriods}`,
        'Classes & Sections',
        `${timetable.metrics.totalSectionsScheduled} section(s)`,
      ],
      [
        'Active Teachers Scheduled',
        `${timetable.metrics.totalTeachersScheduled} teacher(s)`,
        'Working Week',
        `${timetable.workingDays.length} days × ${timetable.periodsPerDay} periods`,
      ],
      [
        'Teacher Conflicts',
        String(timetable.metrics.teacherConflicts),
        'Section Conflicts',
        String(timetable.metrics.sectionConflicts),
      ],
      [
        'Subject Spread Score',
        `${timetable.metrics.subjectSpreadScore}%`,
        'Daily Balance Score',
        `${timetable.metrics.dailyBalanceScore}%`,
      ],
    ],
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 3, lineColor: [203, 213, 225], lineWidth: 0.25 },
    headStyles: { fillColor: [30, 64, 175], textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [248, 250, 252] },
      2: { fontStyle: 'bold', fillColor: [248, 250, 252] },
    },
  });

  // Teacher Workload Summary on page 1
  const summaryStartY = getLastTableY(doc, 90) + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('Faculty Workload Summary', 14, summaryStartY);

  const teacherPeriods = new Map<string, number>();
  for (const slot of timetable.slots) {
    teacherPeriods.set(slot.teacherId, (teacherPeriods.get(slot.teacherId) ?? 0) + 1);
  }

  autoTable(doc, {
    startY: summaryStartY + 3,
    margin: { left: 14, right: 14, bottom: 16 },
    head: [['Code', 'Teacher Name', 'Department', 'Scheduled Periods', 'Max Cap', 'Utilization']],
    body: teachers.map((t) => {
      const assigned = teacherPeriods.get(t.id) ?? 0;
      const pct = t.maxWeeklyPeriods > 0 ? Math.round((assigned / t.maxWeeklyPeriods) * 100) : 0;
      return [t.teacherCode, t.name, t.department, String(assigned), String(t.maxWeeklyPeriods), `${pct}%`];
    }),
    theme: 'striped',
    styles: { fontSize: 8, cellPadding: 2.5, lineColor: [226, 232, 240], lineWidth: 0.2 },
    headStyles: { fillColor: [79, 70, 229], textColor: [255, 255, 255], fontStyle: 'bold' },
  });

  // Section-by-section pages
  const selectedKeySet = new Set(timetable.selectedSectionKeys);
  for (const cls of classes) {
    for (const sec of cls.sections) {
      const key = `${cls.id}::${sec.id}`;
      if (selectedKeySet.size > 0 && !selectedKeySet.has(key)) continue;

      doc.addPage('a4', 'landscape');
      const sectionStartY = drawDocumentHeader(
        doc,
        settings,
        `${cls.name} – Section ${sec.name}`,
        `Room: ${sec.roomNumber}  •  Capacity: ${sec.capacity}`
      );
      renderScheduleTable(doc, sectionStartY + 2, headRow, buildClassSectionRows(cls, sec, ctx));
    }
  }

  drawDocumentFooters(doc, timetable.generatedAt, 'Master Timetable');
  return doc;
}

/**
 * B. Teacher-wise Individual PDF
 */
export function buildTeacherTimetablePdf(
  teacher: Teacher,
  ctx: TimetableExportContext
): jsPDF {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const { timetable, settings } = ctx;
  const scheduledCount = timetable.slots.filter((s) => s.teacherId === teacher.id).length;

  const y = drawDocumentHeader(
    doc,
    settings,
    `Teacher Timetable: ${teacher.name}`,
    `${teacher.teacherCode}  •  ${teacher.department}`
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  const quals = teacher.qualifications.length > 0 ? teacher.qualifications.join(', ') : '—';
  doc.text(
    `Qualifications: ${quals}    |    Weekly Periods: ${scheduledCount} / ${teacher.maxWeeklyPeriods} max`,
    14,
    y + 3
  );

  const headRow = buildPeriodHeadRow(settings, timetable);
  renderScheduleTable(doc, y + 7, headRow, buildTeacherRows(teacher, ctx));

  drawDocumentFooters(doc, timetable.generatedAt, `${teacher.name} (${teacher.teacherCode})`);
  return doc;
}

/**
 * C. Class-wise Individual PDF
 */
export function buildClassTimetablePdf(
  cls: SchoolClass,
  sec: Section,
  ctx: TimetableExportContext
): jsPDF {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const { timetable, settings, teachers } = ctx;
  const teacherById = new Map(teachers.map((t) => [t.id, t]));
  const classTeacher = sec.classTeacherId ? teacherById.get(sec.classTeacherId)?.name : undefined;
  const scheduledCount = timetable.slots.filter(
    (s) => s.classId === cls.id && s.sectionId === sec.id
  ).length;

  const y = drawDocumentHeader(
    doc,
    settings,
    `${cls.name} – Section ${sec.name}`,
    `Room: ${sec.roomNumber}  •  Scheduled Periods: ${scheduledCount}`
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Class Teacher: ${classTeacher ?? 'Not assigned'}    |    Capacity: ${sec.capacity} students    |    Week: ${timetable.weekLabel ?? timetable.academicYear}`,
    14,
    y + 3
  );

  const headRow = buildPeriodHeadRow(settings, timetable);
  renderScheduleTable(doc, y + 7, headRow, buildClassSectionRows(cls, sec, ctx));

  drawDocumentFooters(doc, timetable.generatedAt, `${cls.name} – Section ${sec.name}`);
  return doc;
}

/**
 * D. Bulk ZIP archive containing Master PDF, all Class-wise PDFs, and all Teacher-wise PDFs
 */
export async function buildBulkTimetablesZip(
  ctx: TimetableExportContext
): Promise<Blob> {
  const zip = new JSZip();
  const { timetable, classes, teachers } = ctx;
  const selectedKeySet = new Set(timetable.selectedSectionKeys);

  const masterDoc = buildMasterTimetablePdf(ctx);
  zip.file('Master-Timetable.pdf', masterDoc.output('arraybuffer'));

  const classesFolder = zip.folder('classes');
  if (classesFolder) {
    for (const cls of classes) {
      for (const sec of cls.sections) {
        const key = `${cls.id}::${sec.id}`;
        if (selectedKeySet.size > 0 && !selectedKeySet.has(key)) continue;
        const classDoc = buildClassTimetablePdf(cls, sec, ctx);
        const filename = `${sanitizeFilename(cls.name)}-Section-${sanitizeFilename(sec.name)}.pdf`;
        classesFolder.file(filename, classDoc.output('arraybuffer'));
      }
    }
  }

  const teachersFolder = zip.folder('teachers');
  if (teachersFolder) {
    for (const teacher of teachers) {
      const hasSlots = timetable.slots.some((s) => s.teacherId === teacher.id);
      if (!hasSlots && teachers.length > 0) continue;
      const teacherDoc = buildTeacherTimetablePdf(teacher, ctx);
      const filename = `${sanitizeFilename(teacher.teacherCode)}-${sanitizeFilename(teacher.name)}.pdf`;
      teachersFolder.file(filename, teacherDoc.output('arraybuffer'));
    }
  }

  return zip.generateAsync({ type: 'blob' });
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function downloadMasterTimetablePdf(ctx: TimetableExportContext): void {
  const doc = buildMasterTimetablePdf(ctx);
  const prefix = sanitizeFilename(ctx.settings.schoolName || 'School');
  doc.save(`${prefix}-Master-Timetable.pdf`);
}

export function downloadTeacherTimetablePdf(
  teacher: Teacher,
  ctx: TimetableExportContext
): void {
  const doc = buildTeacherTimetablePdf(teacher, ctx);
  doc.save(`${sanitizeFilename(teacher.teacherCode)}-${sanitizeFilename(teacher.name)}-Timetable.pdf`);
}

export function downloadClassTimetablePdf(
  cls: SchoolClass,
  sec: Section,
  ctx: TimetableExportContext
): void {
  const doc = buildClassTimetablePdf(cls, sec, ctx);
  doc.save(`${sanitizeFilename(cls.name)}-Section-${sanitizeFilename(sec.name)}-Timetable.pdf`);
}

export async function downloadBulkTimetablesZip(
  ctx: TimetableExportContext
): Promise<void> {
  const blob = await buildBulkTimetablesZip(ctx);
  const prefix = sanitizeFilename(ctx.settings.schoolName || 'School');
  triggerDownload(blob, `${prefix}-All-Timetables.zip`);
}
