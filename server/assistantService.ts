import type {
  AssistantConversationTurn,
  AssistantWorkspaceContext,
} from '../src/types/index.ts';
import {
  GEMINI_FLASH_MODEL,
  getGeminiClient,
  withGeminiRetry,
} from './geminiClient.ts';

function formatWorkspaceContext(ctx?: AssistantWorkspaceContext): string {
  if (!ctx) {
    return 'No live school workspace snapshot was attached to this request.';
  }

  const lines: string[] = [
    `School: ${ctx.schoolName || 'Not set yet'} | Academic Year: ${ctx.academicYear}`,
    `Schedule: ${ctx.workingDays.join(', ')} (${ctx.workingDays.length} days/week), ${ctx.periodsPerDay} periods/day (${ctx.periodDurationMinutes} min each), starts ${ctx.schoolStartTime}`,
    `Breaks: ${
      ctx.shortBreakAfterPeriod
        ? `Short break after P${ctx.shortBreakAfterPeriod} (${ctx.shortBreakDurationMinutes ?? 15} min); `
        : ''
    }Lunch after P${ctx.lunchBreakAfterPeriod} (${ctx.lunchDurationMinutes} min) | Max consecutive periods/teacher: ${ctx.maxConsecutivePeriodsPerTeacher}`,
    `Totals: ${ctx.totals.teachers} teachers (${ctx.totals.activeTeachers} active), ${ctx.totals.subjects} subjects, ${ctx.totals.classes} classes, ${ctx.totals.sections} sections, ${ctx.totals.assignments} teaching assignments (${ctx.totals.totalAssignedPeriods} assigned periods/week). Readiness: ${ctx.totals.readinessPassed}/${ctx.totals.readinessTotal} checks passed. Conflicts: ${ctx.totals.errorConflicts} errors, ${ctx.totals.warningConflicts} warnings.`,
  ];

  if (ctx.teachers.length > 0) {
    lines.push('', 'TEACHERS:');
    for (const t of ctx.teachers.slice(0, 60)) {
      const unavail =
        t.unavailableDays.length > 0 ? ` | Unavail: ${t.unavailableDays.join(', ')}` : '';
      lines.push(
        `- ${t.name} (${t.teacherCode}, ${t.department}, ${t.status}): ${t.assignedPeriods}/${t.maxWeeklyPeriods} periods (${t.utilizationPercent}%, ${t.workloadStatus}) | Subjects: ${t.eligibleSubjects.join(', ') || 'None'} | Classes: ${t.eligibleClasses.join(', ') || 'None'}${unavail}`
      );
    }
  }

  if (ctx.subjects.length > 0) {
    lines.push('', 'SUBJECTS:');
    for (const s of ctx.subjects.slice(0, 60)) {
      lines.push(
        `- ${s.name} (${s.code}, ${s.department}, ${s.status}): ${s.defaultWeeklyPeriods} default periods/week${s.requiresLab ? ' [Lab]' : ''}`
      );
    }
  }

  if (ctx.classes.length > 0) {
    lines.push('', 'CLASSES & SECTIONS:');
    for (const c of ctx.classes.slice(0, 40)) {
      const secText = c.sections
        .map(
          (sec) =>
            `${sec.name} (Rm ${sec.roomNumber}, cap ${sec.capacity}, ${sec.assignedPeriods}/${sec.weeklyCapacity} periods${sec.classTeacherName ? `, CT: ${sec.classTeacherName}` : ''})`
        )
        .join('; ');
      lines.push(`- ${c.name}${c.academicTrack ? ` [${c.academicTrack}]` : ''}: ${secText || 'No sections'}`);
    }
  }

  if (ctx.assignments.length > 0) {
    lines.push('', 'TEACHING ASSIGNMENTS:');
    for (const a of ctx.assignments.slice(0, 120)) {
      lines.push(
        `- ${a.className}-${a.sectionName}: ${a.subjectName} (${a.subjectCode}) -> ${a.teacherName}, ${a.requiredWeeklyPeriods} periods/week`
      );
    }
  }

  if (ctx.conflicts.length > 0) {
    lines.push('', 'DETECTED CONFLICTS & WARNINGS:');
    for (const item of ctx.conflicts.slice(0, 40)) {
      lines.push(`- [${item.severity.toUpperCase()}] ${item.category} - ${item.title}: ${item.detail}`);
    }
  }

  return lines.join('\n');
}

function buildSystemInstruction(workspaceContext?: AssistantWorkspaceContext): string {
  return [
    'You are the scheduling assistant for Smart Timetable Generator, a school timetable management application.',
    'Help the school administrator analyse teacher workloads, subject distributions, class/section coverage, teaching assignments, bell schedule settings, and scheduling conflicts.',
    'Rules:',
    '- Base factual claims strictly on the LIVE WORKSPACE SNAPSHOT below. Never invent teachers, subjects, classes, or conflict counts.',
    '- Clearly distinguish between live data facts and general scheduling best-practice suggestions.',
    '- When ready, direct the administrator to generate conflict-free timetables and download PDF/ZIP exports on the Timetable Generator page.',
    '- Keep answers concise, structured, practical, and easy to scan using plain text headings and bullet points (- ). Avoid overly verbose essays.',
    '- If data is missing or incomplete, call it out clearly and suggest the exact next action.',
    '',
    '=== LIVE WORKSPACE SNAPSHOT ===',
    formatWorkspaceContext(workspaceContext),
  ].join('\n');
}

function extractReplyText(interaction: {
  output_text?: string;
  steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
}): string {
  const direct = interaction.output_text?.trim();
  if (direct) return direct;

  if (Array.isArray(interaction.steps)) {
    const chunks: string[] = [];
    for (const step of interaction.steps) {
      if (step?.type === 'model_output' && Array.isArray(step.content)) {
        for (const block of step.content) {
          if (block?.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
            chunks.push(block.text.trim());
          }
        }
      }
    }
    if (chunks.length > 0) return chunks.join('\n\n');
  }

  return '';
}

export async function generateAssistantReply(
  messages: AssistantConversationTurn[],
  workspaceContext?: AssistantWorkspaceContext
): Promise<{ reply: string; model: string }> {
  const ai = getGeminiClient();
  const systemInstruction = buildSystemInstruction(workspaceContext);

  // Cap history to the most recent 20 turns to stay fast and focused
  const recentMessages = messages.slice(-20);

  const interaction = await withGeminiRetry(async () => {
    if (recentMessages.length === 1) {
      return ai.interactions.create({
        model: GEMINI_FLASH_MODEL,
        input: recentMessages[0].content,
        system_instruction: systemInstruction,
        store: false,
      });
    }

    const inputTurns = recentMessages.map((turn) =>
      turn.role === 'user'
        ? {
            type: 'user_input' as const,
            content: [{ type: 'text' as const, text: turn.content }],
          }
        : {
            type: 'model_output' as const,
            content: [{ type: 'text' as const, text: turn.content }],
          }
    );

    return ai.interactions.create({
      model: GEMINI_FLASH_MODEL,
      input: inputTurns,
      system_instruction: systemInstruction,
      store: false,
    });
  });

  const reply = extractReplyText(interaction as Parameters<typeof extractReplyText>[0]);
  if (!reply) {
    throw new Error(
      'Gemini returned an empty response. Please rephrase your question and try again.'
    );
  }

  return {
    reply,
    model: GEMINI_FLASH_MODEL,
  };
}
