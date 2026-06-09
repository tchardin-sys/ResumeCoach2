export interface SavedResume {
  id: string;
  title: string;
  resumeText: string;
  lastJobTitle?: string;
  lastCompanyName?: string;
  savedAt: string;
  associatedScore?: number;
}

export interface JournalEntry {
  id: string;
  achievement: string;
  measurableResult?: string;
  toolsUsed?: string;
  skills?: string;
  createdAt: string;
}

export interface AnalysisResult {
  matchScore: number;
  matchLevel: string;
  strongSkills: string[];
  suggestedKeywords: string[];
  resumeGaps: string[];
  quickAdvice: string;
}
