import React, { useState, useEffect } from "react";
import { JournalEntry, AnalysisResult, SavedResume } from "./types";
import {
  initialJobDescription,
  initialResume,
  initialAnalysisResult,
  initialJournalEntries,
  initialSavedResumes,
} from "./data";
import AnalysisTab from "./components/AnalysisTab";
import JournalTab from "./components/JournalTab";
import SavedResumesTab from "./components/SavedResumesTab";
import BulletModal from "./components/BulletModal";

export default function App() {
  // Navigation active tab
  const [activeTab, setActiveTab] = useState<"analysis" | "journal" | "saved">("analysis");

  // Input states
  const [jobDescription, setJobDescription] = useState(() => {
    const saved = localStorage.getItem("rfc_job_desc");
    return saved !== null ? saved : initialJobDescription;
  });
  const [resume, setResume] = useState(() => {
    const saved = localStorage.getItem("rfc_resume");
    return saved !== null ? saved : initialResume;
  });

  // Analysis result state - preloaded with high fidelity initial output matching the design mockup!
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(() => {
    const saved = localStorage.getItem("rfc_analysis_result");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return initialAnalysisResult;
      }
    }
    return initialAnalysisResult;
  });

  // Journal entries state
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>(() => {
    const saved = localStorage.getItem("rfc_journal_entries");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return initialJournalEntries;
      }
    }
    return initialJournalEntries;
  });

  // Saved resumes state
  const [savedResumes, setSavedResumes] = useState<SavedResume[]>(() => {
    const saved = localStorage.getItem("rfc_saved_resumes");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return initialSavedResumes;
      }
    }
    return initialSavedResumes;
  });

  // Loading, API and modal states
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [generatingBulletId, setGeneratingBulletId] = useState<string | null>(null);
  const [modalBullets, setModalBullets] = useState<string[]>([]);
  const [modalTitle, setModalTitle] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Sync state to local storage
  useEffect(() => {
    localStorage.setItem("rfc_job_desc", jobDescription);
  }, [jobDescription]);

  useEffect(() => {
    localStorage.setItem("rfc_resume", resume);
  }, [resume]);

  useEffect(() => {
    if (analysisResult) {
      localStorage.setItem("rfc_analysis_result", JSON.stringify(analysisResult));
    } else {
      localStorage.removeItem("rfc_analysis_result");
    }
  }, [analysisResult]);

  useEffect(() => {
    localStorage.setItem("rfc_journal_entries", JSON.stringify(journalEntries));
  }, [journalEntries]);

  useEffect(() => {
    localStorage.setItem("rfc_saved_resumes", JSON.stringify(savedResumes));
  }, [savedResumes]);

  // Handle saving current active resume to Saved Resumes library
  const handleSaveCurrentResume = (
    title: string,
    role?: string,
    company?: string,
    score?: number
  ) => {
    const formattedDate = new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    const newSaved: SavedResume = {
      id: "resume-" + Date.now(),
      title,
      resumeText: resume,
      lastJobTitle: role,
      lastCompanyName: company,
      savedAt: formattedDate,
      associatedScore: score,
    };
    setSavedResumes([newSaved, ...savedResumes]);
  };

  // Delete resume from library
  const handleDeleteResume = (id: string) => {
    setSavedResumes(savedResumes.filter((item) => item.id !== id));
  };

  // Load resume back into workspace editor and switch active view tab
  const handleLoadResume = (draft: SavedResume) => {
    setResume(draft.resumeText);
    if (draft.associatedScore !== undefined) {
      // Keep alignment context
      setAnalysisResult((prev) =>
        prev ? { ...prev, matchScore: draft.associatedScore! } : null
      );
    }
    setActiveTab("analysis");
  };

  // Handle client-side analysis call (calls our server.ts backend)
  const handleAnalyze = async () => {
    if (!jobDescription.trim() || !resume.trim()) {
      setAnalysisError("Please paste both a Target Job Description and Current Resume text.");
      return;
    }

    setLoadingAnalysis(true);
    setAnalysisError(null);

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resume, jobDescription }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `Server responded with status ${response.status}`);
      }

      const data: AnalysisResult = await response.json();
      setAnalysisResult(data);
    } catch (err: any) {
      console.error(err);
      setAnalysisError(err?.message || "Failed to finalize analysis. Setup your GEMINI_API_KEY in active Secrets.");
    } finally {
      setLoadingAnalysis(false);
    }
  };

  // Generate resume bullet points from an accomplishment journal entry
  const handleGenerateBullets = async (entry: JournalEntry) => {
    setGeneratingBulletId(entry.id);
    try {
      const response = await fetch("/api/generate-bullet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          achievement: entry.achievement,
          measurableResult: entry.measurableResult,
          toolsUsed: entry.toolsUsed,
          skills: entry.skills,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || `Server responded with status ${response.status}`);
      }

      const data = await response.json();
      if (data && Array.isArray(data.bullets)) {
        setModalBullets(data.bullets);
        setModalTitle(entry.achievement);
        setIsModalOpen(true);
      } else {
        throw new Error("No bullet list returned from model.");
      }
    } catch (err: any) {
      console.error(err);
      alert(err?.message || "Could not generate resume bullet points. Please verify environment.");
    } finally {
      setGeneratingBulletId(null);
    }
  };

  // Add accomplishment win to list
  const handleAddJournalEntry = (newVal: Omit<JournalEntry, "id" | "createdAt">) => {
    const standardDate = new Date();
    // Simple custom time format
    const formatted = "Just now";
    const entry: JournalEntry = {
      id: "journal-" + Date.now(),
      achievement: newVal.achievement,
      measurableResult: newVal.measurableResult,
      toolsUsed: newVal.toolsUsed,
      skills: newVal.skills,
      createdAt: formatted,
    };
    setJournalEntries([entry, ...journalEntries]);
  };

  // Delete journal entry from list
  const handleDeleteJournalEntry = (id: string) => {
    setJournalEntries(journalEntries.filter((item) => item.id !== id));
  };

  // Reset inputs back to beautiful sample data
  const handleLoadSamples = () => {
    setJobDescription(initialJobDescription);
    setResume(initialResume);
    setAnalysisResult(initialAnalysisResult);
    setAnalysisError(null);
  };

  return (
    <div className="bg-[#f8fafc] text-slate-900 font-sans min-h-screen flex flex-col justify-between">
      {/* Top Banner & Navigation */}
      <div>
        <nav className="bg-white border-b border-slate-200 sticky top-0 z-40">
          <div className="max-w-7xl mx-auto px-6 h-16 flex justify-between items-center">
            <div className="flex items-center gap-8">
              <span className="text-lg font-bold text-slate-800 flex items-center gap-2">
                <span className="material-symbols-outlined text-teal-600 text-2xl select-none">assignment_turned_in</span>
                Resume Fit Coach
              </span>
              <div className="hidden md:flex gap-6 items-center">
                <button
                  onClick={() => setActiveTab("analysis")}
                  className={`text-sm font-semibold transition-all px-1 py-1 border-b-2 ${
                    activeTab === "analysis"
                      ? "border-teal-600 text-teal-600"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Dashboard
                </button>
                <button
                  onClick={() => setActiveTab("journal")}
                  className={`text-sm font-semibold transition-all px-1 py-1 border-b-2 ${
                    activeTab === "journal"
                      ? "border-teal-600 text-teal-600"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Accomplishments
                </button>
                <button
                  onClick={() => setActiveTab("saved")}
                  className={`text-sm font-semibold transition-all px-1 py-1 border-b-2 ${
                    activeTab === "saved"
                      ? "border-teal-600 text-teal-600"
                      : "border-transparent text-slate-500 hover:text-slate-800"
                  }`}
                >
                  Saved Resumes
                </button>
                <button
                  onClick={handleLoadSamples}
                  className="text-sm font-semibold text-slate-500 hover:text-slate-850 px-2 py-1 rounded hover:bg-slate-50 transition-colors"
                  title="Reload template data"
                >
                  Reset Template Data
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={handleLoadSamples}
                className="bg-slate-100 text-slate-700 font-bold px-3 py-2 rounded-lg text-xs hover:bg-slate-200 transition-all flex items-center gap-1"
                title="Loads standard mockup inputs"
              >
                <span className="material-symbols-outlined text-[16px]">restart_alt</span>
                <span className="hidden sm:inline">Reset Baseline</span>
              </button>
              <button
                onClick={handleAnalyze}
                disabled={loadingAnalysis}
                className="bg-teal-600 text-white font-bold px-4 py-2 rounded-lg text-xs hover:bg-teal-700 transition-all flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-[16px]">analytics</span>
                <span>{loadingAnalysis ? "Analyzing..." : "Analyze Resume"}</span>
              </button>
              <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-200 bg-slate-50 p-0.5 select-none shrink-0" title="Terah C. Hardin (terah.c.hardin@gmail.com)">
                <img
                  alt="User avatar placeholder"
                  className="w-full h-full rounded-full"
                  src="https://lh3.googleusercontent.com/aida-public/AB6AXuClROf_DRXuGh9oRBnSWpUG5f2UHwx4CE5dLUwSyE-bXIyJgsnhS9kPswTy-dIgWd2kHIXpADcK5-1NO1rQNKpc5J6lwA62hhbcJK7t32rSxBP_MbjdnTTWYs2aOMWacgDGXf-QV8Rey8BgjkGjW4iiCjH4SAo3frCMzmCyvdKCniLLa2-JDwkk1tH6Tpq_k4sZ40fzJO5cQeWHvIzacuh5jhl4YEApZbRL3wCNbI5GZzkRawlwpv7h0rlbHWSIupLcFuCMD19EE4M"
                  onError={(e) => {
                    // Fallback visually if access is blocked or expired
                    (e.target as HTMLImageElement).src = `https://api.dicebear.com/7.x/initials/svg?seed=Terah&backgroundColor=0d9488&textColor=ffffff`;
                  }}
                />
              </div>
            </div>
          </div>
        </nav>

        {/* Hero Section Container */}
        <main className="max-w-7xl mx-auto px-6 py-8 md:py-12 space-y-8">
          <header className="max-w-3xl">
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-slate-900 mb-3">
              Compare your resume to a job description
            </h1>
            <p className="text-slate-500 text-base md:text-lg font-normal leading-relaxed">
              Get truthful, AI-powered tailoring advice to bridge the gap between your experience and your target role.
            </p>
          </header>

          {/* Navigation Tab Heads */}
          <div className="border-b border-slate-200 flex gap-6">
            <button
              onClick={() => setActiveTab("analysis")}
              className={`pb-3 px-2 font-bold text-sm sm:text-base transition-all flex items-center gap-2 border-b-2 -mb-px ${
                activeTab === "analysis"
                  ? "border-teal-600 text-teal-600"
                  : "border-transparent text-slate-500 hover:text-teal-600"
              }`}
            >
              <span className="material-symbols-outlined text-[20px]">analytics</span>
              Resume Analysis
            </button>
            <button
              onClick={() => setActiveTab("journal")}
              className={`pb-3 px-2 font-bold text-sm sm:text-base transition-all flex items-center gap-2 border-b-2 -mb-px ${
                activeTab === "journal"
                  ? "border-teal-600 text-teal-600"
                  : "border-transparent text-slate-500 hover:text-teal-600"
              }`}
            >
              <span className="material-symbols-outlined text-[20px]">history_edu</span>
              Accomplishments Journal
            </button>
            <button
              onClick={() => setActiveTab("saved")}
              className={`pb-3 px-2 font-bold text-sm sm:text-base transition-all flex items-center gap-2 border-b-2 -mb-px ${
                activeTab === "saved"
                  ? "border-teal-600 text-teal-600"
                  : "border-transparent text-slate-500 hover:text-teal-600"
              }`}
            >
              <span className="material-symbols-outlined text-[20px]">folder_copy</span>
              Saved Resumes
            </button>
          </div>

          {/* Switch Tab Content views dynamically */}
          <div>
            {activeTab === "analysis" && (
              <AnalysisTab
                resume={resume}
                setResume={setResume}
                jobDescription={jobDescription}
                setJobDescription={setJobDescription}
                onAnalyze={handleAnalyze}
                loading={loadingAnalysis}
                result={analysisResult}
                errorMessage={analysisError}
              />
            )}
            {activeTab === "journal" && (
              <JournalTab
                entries={journalEntries}
                onAddEntry={handleAddJournalEntry}
                onDeleteEntry={handleDeleteJournalEntry}
                onGenerateBullets={handleGenerateBullets}
                generatingBulletId={generatingBulletId}
              />
            )}
            {activeTab === "saved" && (
              <SavedResumesTab
                savedResumes={savedResumes}
                currentResumeText={resume}
                onSaveCurrentResume={handleSaveCurrentResume}
                onDeleteResume={handleDeleteResume}
                onLoadResume={handleLoadResume}
                currentMatchScore={analysisResult?.matchScore}
              />
            )}
          </div>
        </main>
      </div>

      {/* Styled Footer */}
      <footer className="w-full py-8 border-t border-slate-200 px-6 bg-white mt-16 text-slate-500">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-4 text-xs font-medium">
          <div className="flex items-center gap-2.5">
            <span className="font-bold text-slate-700">Resume Fit Coach AI Studio</span>
            <span className="text-slate-300">|</span>
            <span>&copy; 2026</span>
          </div>
          <div className="flex gap-6">
            <span className="hover:text-teal-600 cursor-pointer transition-colors">Privacy Policy</span>
            <span className="hover:text-teal-600 cursor-pointer transition-colors">Terms of Service</span>
            <span className="hover:text-teal-600 cursor-pointer transition-colors">Contact Support</span>
          </div>
        </div>
      </footer>

      {/* Modern AI Bullet point showcase modal overlay */}
      <BulletModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        bullets={modalBullets}
        achievementTitle={modalTitle}
      />
    </div>
  );
}
