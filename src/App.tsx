/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { GoogleGenAI, Type } from "@google/genai";
import { 
  Youtube, 
  Search, 
  Loader2, 
  BarChart3, 
  Users, 
  Tag, 
  MessageSquare, 
  ThumbsUp, 
  Eye,
  AlertCircle,
  Sparkles,
  Clock,
  Copy,
  Download,
  Check,
  ChevronRight,
  ChevronDown,
  ExternalLink
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import Markdown from 'react-markdown';

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Types
interface VideoMetadata {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  viewCount: string;
  likeCount: string;
  commentCount: string;
  publishedAt: string;
}

interface AIAnalysis {
  topicSummary: string;
  contentCategory: string;
  audienceType: string;
  seoKeywords: string[];
  engagementAnalysis: string;
  overallRating: string;
  viralProbability: number; // Percentage from 0 to 100
  recommendedUploadTime: string; // e.g., "6:00 PM"
}

// Circular Progress Component
function CircularProgress({ percentage, label }: { percentage: number, label: string }) {
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  return (
    <div className="relative flex flex-col items-center justify-center">
      <svg className="w-32 h-32 transform -rotate-90">
        {/* Background Circle */}
        <circle
          cx="64"
          cy="64"
          r={radius}
          stroke="currentColor"
          strokeWidth="8"
          fill="transparent"
          className="text-white/5"
        />
        {/* Progress Circle */}
        <motion.circle
          cx="64"
          cy="64"
          r={radius}
          stroke="currentColor"
          strokeWidth="8"
          fill="transparent"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset }}
          transition={{ duration: 1.5, ease: "easeOut" }}
          strokeLinecap="round"
          className="text-emerald-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <motion.span 
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.5 }}
          className="text-xs font-bold uppercase tracking-tighter text-emerald-400"
        >
          {label}
        </motion.span>
        <motion.span 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.8 }}
          className="text-2xl font-black tracking-tighter"
        >
          {percentage}%
        </motion.span>
      </div>
    </div>
  );
}

// Expandable Section Component
function ExpandableSection({ title, children, defaultExpanded = true }: { title: string, children: React.ReactNode, defaultExpanded?: boolean }) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);

  return (
    <section className="border-b border-white/5 last:border-0 pb-8 last:pb-0">
      <button 
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between group py-2"
      >
        <h4 className="text-xs font-bold uppercase tracking-widest text-white/40 group-hover:text-white/60 transition-colors">
          {title}
        </h4>
        <div className={cn(
          "p-1 rounded-md bg-white/5 text-white/40 group-hover:text-emerald-400 transition-all",
          isExpanded && "rotate-180"
        )}>
          <ChevronDown className="w-4 h-4" />
        </div>
      </button>
      
      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div className="pt-4">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

export default function App() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [videoData, setVideoData] = useState<VideoMetadata | null>(null);
  const [analysis, setAnalysis] = useState<AIAnalysis | null>(null);
  const [copied, setCopied] = useState(false);

  const extractVideoId = (url: string) => {
    const patterns = [
      /(?:https?:\/\/)?(?:www\.)?youtube\.com\/watch\?v=([^&]+)/,
      /(?:https?:\/\/)?(?:www\.)?youtube\.com\/shorts\/([^?&/]+)/,
      /(?:https?:\/\/)?(?:www\.)?youtu\.be\/([^?&/]+)/,
      /(?:https?:\/\/)?(?:www\.)?youtube\.com\/embed\/([^?&/]+)/,
      /(?:https?:\/\/)?(?:www\.)?youtube\.com\/v\/([^?&/]+)/
    ];

    for (const pattern of patterns) {
      const match = url.match(pattern);
      if (match && match[1]) return match[1];
    }
    return null;
  };

  const fetchVideoMetadata = async (videoId: string): Promise<VideoMetadata> => {
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!apiKey) {
      throw new Error('YouTube API Key is missing. Please add it to your environment variables.');
    }

    const response = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${videoId}&key=${apiKey}`
    );

    if (!response.ok) {
      throw new Error('Failed to fetch video data from YouTube API.');
    }

    const data = await response.json();
    if (!data.items || data.items.length === 0) {
      throw new Error('Video not found. Please check the URL.');
    }

    const item = data.items[0];
    return {
      id: videoId,
      title: item.snippet.title,
      description: item.snippet.description,
      thumbnail: item.snippet.thumbnails.maxres?.url || item.snippet.thumbnails.high?.url || item.snippet.thumbnails.default?.url,
      viewCount: item.statistics.viewCount,
      likeCount: item.statistics.likeCount,
      commentCount: item.statistics.commentCount,
      publishedAt: item.snippet.publishedAt,
    };
  };

  const analyzeWithGemini = async (metadata: VideoMetadata, isShort: boolean): Promise<AIAnalysis> => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('Gemini API Key is missing.');
    }

    const ai = new GoogleGenAI({ apiKey });
    const model = "gemini-3-flash-preview";

    const prompt = `Analyze the following YouTube ${isShort ? 'Short' : 'video'} details and provide a structured analysis.
    
    Type: ${isShort ? 'YouTube Short (Vertical Video)' : 'Standard YouTube Video'}
    Title: ${metadata.title}
    Description: ${metadata.description.substring(0, 2000)} // Truncate to avoid token limits
    Views: ${metadata.viewCount}
    Likes: ${metadata.likeCount}
    Comments: ${metadata.commentCount}

    Please provide:
    1. A concise topic summary.
    2. The most appropriate content category.
    3. The target audience type.
    4. 5-10 SEO keyword suggestions.
    5. An analysis of the engagement (likes/views ratio, etc).
    6. An overall rating of the video content quality and potential (e.g., 8.5/10).
    7. A "viral probability" percentage (0-100) based on current trends, engagement, and content hook potential. ${isShort ? 'Consider the high-velocity nature of Shorts.' : ''}
    8. A "recommended upload time" (e.g., "6:45 PM") that would be optimal for this specific niche and target audience to maximize initial views.`;

    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            topicSummary: { type: Type.STRING },
            contentCategory: { type: Type.STRING },
            audienceType: { type: Type.STRING },
            seoKeywords: { 
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            engagementAnalysis: { type: Type.STRING },
            overallRating: { type: Type.STRING },
            viralProbability: { type: Type.NUMBER },
            recommendedUploadTime: { type: Type.STRING },
          },
          required: ["topicSummary", "contentCategory", "audienceType", "seoKeywords", "engagementAnalysis", "overallRating", "viralProbability", "recommendedUploadTime"]
        }
      }
    });

    return JSON.parse(response.text);
  };

  const handleCopyDescription = () => {
    if (videoData?.description) {
      navigator.clipboard.writeText(videoData.description);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const downloadThumbnail = async () => {
    if (!videoData) return;
    try {
      // Use the highest quality thumbnail available
      const response = await fetch(videoData.thumbnail);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `youtube-thumbnail-${videoData.id}.jpg`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      // Fallback: open in new tab if fetch fails (CORS)
      window.open(videoData.thumbnail, '_blank');
    }
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    const videoId = extractVideoId(url);
    
    if (!videoId) {
      setError('Invalid YouTube URL. Please enter a valid link.');
      return;
    }

    setLoading(true);
    setError(null);
    setVideoData(null);
    setAnalysis(null);

    try {
      const metadata = await fetchVideoMetadata(videoId);
      setVideoData(metadata);
      
      const isShort = url.includes('/shorts/');
      const aiResult = await analyzeWithGemini(metadata, isShort);
      setAnalysis(aiResult);
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred.');
    } finally {
      setLoading(false);
    }
  };

  const formatNumber = (num: string) => {
    const n = parseInt(num);
    if (isNaN(n)) return '0';
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return n.toString();
  };

  const formatTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  const getRatingLabel = (prob: number) => {
    if (prob >= 90) return "Viral";
    if (prob >= 75) return "Great";
    if (prob >= 50) return "Good";
    if (prob >= 30) return "Fair";
    return "Low";
  };

  return (
    <div className="min-h-screen bg-[#050505] text-white font-sans selection:bg-emerald-500/30">
      {/* Header */}
      <header className="border-b border-white/5 bg-black/50 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-emerald-500 rounded-lg flex items-center justify-center shadow-[0_0_20px_rgba(16,185,129,0.3)]">
              <Youtube className="w-5 h-5 text-black" />
            </div>
            <h1 className="text-lg font-semibold tracking-tight">AI Video Analyzer</h1>
          </div>
          <div className="hidden sm:flex items-center gap-4 text-xs font-medium text-white/40 uppercase tracking-widest">
            <span>Powered by Gemini 3</span>
            <div className="w-1 h-1 rounded-full bg-white/20" />
            <span>YouTube Data API</span>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-12">
        {/* Hero Section */}
        <div className="max-w-3xl mx-auto text-center mb-16">
          <motion.h2 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-4xl sm:text-6xl font-bold tracking-tighter mb-6 bg-gradient-to-b from-white to-white/50 bg-clip-text text-transparent"
          >
            Unlock Deep Insights From Any Video
          </motion.h2>
          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="text-lg text-white/60 mb-10"
          >
            Paste a YouTube link below to get a comprehensive AI-powered analysis of its content, audience, and performance.
          </motion.p>

          <motion.form 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            onSubmit={handleAnalyze}
            className="relative group"
          >
            <div className="absolute -inset-1 bg-gradient-to-r from-emerald-500 to-cyan-500 rounded-2xl blur opacity-20 group-focus-within:opacity-40 transition duration-500" />
            <div className="relative flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-white/30" />
                <input
                  type="text"
                  placeholder="Paste YouTube URL here..."
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 rounded-xl py-4 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all placeholder:text-white/20"
                />
              </div>
              <button
                type="submit"
                disabled={loading || !url}
                className="bg-emerald-500 hover:bg-emerald-400 disabled:bg-emerald-900 disabled:cursor-not-allowed text-black font-bold px-8 py-4 rounded-xl transition-all flex items-center justify-center gap-2 whitespace-nowrap shadow-[0_0_30px_rgba(16,185,129,0.2)]"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Analyzing...
                  </>
                ) : (
                  <>
                    Analyze Video
                    <ChevronRight className="w-5 h-5" />
                  </>
                )}
              </button>
            </div>
          </motion.form>

          <AnimatePresence>
            {error && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center gap-3 text-red-400 text-sm"
              >
                <AlertCircle className="w-5 h-5 shrink-0" />
                {error}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Results Section */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column: Video Info */}
          <div className="lg:col-span-5 space-y-8">
            <AnimatePresence mode="wait">
              {videoData ? (
                <motion.div
                  key="video-info"
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="space-y-6"
                >
                    <div className="relative aspect-video rounded-2xl overflow-hidden border border-white/10 group">
                      <img 
                        src={videoData.thumbnail} 
                        alt={videoData.title}
                        className="w-full h-full object-cover transition duration-500 group-hover:scale-105"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                      
                      <div className="absolute bottom-4 right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                        <button 
                          onClick={downloadThumbnail}
                          title="Download HD Thumbnail"
                          className="bg-white/10 hover:bg-emerald-500 backdrop-blur-md p-2 rounded-lg transition-colors text-white"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <a 
                          href={`https://youtube.com/watch?v=${videoData.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Open on YouTube"
                          className="bg-white/10 hover:bg-white/20 backdrop-blur-md p-2 rounded-lg transition-colors text-white"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      </div>
                    </div>

                  <div className="space-y-4">
                    <h3 className="text-2xl font-bold leading-tight">{videoData.title}</h3>
                    
                    <div className="grid grid-cols-3 gap-4">
                      <div className="bg-white/5 border border-white/10 p-4 rounded-2xl text-center">
                        <Eye className="w-5 h-5 text-emerald-500 mx-auto mb-2" />
                        <div className="text-lg font-bold">{formatNumber(videoData.viewCount)}</div>
                        <div className="text-[10px] uppercase tracking-wider text-white/40">Views</div>
                      </div>
                      <div className="bg-white/5 border border-white/10 p-4 rounded-2xl text-center">
                        <ThumbsUp className="w-5 h-5 text-emerald-500 mx-auto mb-2" />
                        <div className="text-lg font-bold">{formatNumber(videoData.likeCount)}</div>
                        <div className="text-[10px] uppercase tracking-wider text-white/40">Likes</div>
                      </div>
                      <div className="bg-white/5 border border-white/10 p-4 rounded-2xl text-center">
                        <MessageSquare className="w-5 h-5 text-emerald-500 mx-auto mb-2" />
                        <div className="text-lg font-bold">{formatNumber(videoData.commentCount)}</div>
                        <div className="text-[10px] uppercase tracking-wider text-white/40">Comments</div>
                      </div>
                    </div>

                    <div className="bg-white/5 border border-white/10 p-6 rounded-2xl relative group/desc">
                      <div className="flex items-center justify-between mb-4">
                        <h4 className="text-xs font-bold uppercase tracking-widest text-white/40 flex items-center gap-2">
                          <BarChart3 className="w-4 h-4" />
                          Description Snippet
                        </h4>
                        <button 
                          onClick={handleCopyDescription}
                          className="text-[10px] uppercase tracking-widest font-bold flex items-center gap-1.5 px-2 py-1 rounded bg-white/5 hover:bg-emerald-500/20 hover:text-emerald-400 transition-all text-white/40"
                        >
                          {copied ? (
                            <>
                              <Check className="w-3 h-3" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-sm text-white/60 line-clamp-6 leading-relaxed">
                        {videoData.description || "No description provided."}
                      </p>
                    </div>
                  </div>
                </motion.div>
              ) : (
                <div className="aspect-video rounded-2xl bg-white/5 border border-dashed border-white/10 flex flex-col items-center justify-center text-white/20">
                  <Youtube className="w-12 h-12 mb-4 opacity-20" />
                  <p className="text-sm">Video details will appear here</p>
                </div>
              )}
            </AnimatePresence>
          </div>

          {/* Right Column: AI Analysis */}
          <div className="lg:col-span-7">
            <AnimatePresence mode="wait">
              {analysis ? (
                <motion.div
                  key="analysis"
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  className="space-y-6"
                >
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-2xl font-bold flex items-center gap-2">
                      <Sparkles className="w-6 h-6 text-emerald-500" />
                      AI Analysis
                    </h3>
                    <div className="px-4 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-full text-emerald-400 text-sm font-bold">
                      {analysis.overallRating} Rating
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="bg-white/5 border border-white/10 p-6 rounded-2xl">
                      <h4 className="text-xs font-bold uppercase tracking-widest text-white/40 mb-2 flex items-center gap-2">
                        <Clock className="w-4 h-4" />
                        Actual Upload Time
                      </h4>
                      <p className="text-2xl font-black text-white">{formatTime(videoData.publishedAt)}</p>
                    </div>
                    <div className="bg-white/5 border border-emerald-500/20 p-6 rounded-2xl bg-emerald-500/5">
                      <h4 className="text-xs font-bold uppercase tracking-widest text-emerald-500/60 mb-2 flex items-center gap-2">
                        <Sparkles className="w-4 h-4" />
                        AI Recommended Time
                      </h4>
                      <p className="text-2xl font-black text-emerald-400">{analysis.recommendedUploadTime}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-white/5 border border-white/10 p-6 rounded-2xl">
                      <h4 className="text-xs font-bold uppercase tracking-widest text-white/40 mb-2 flex items-center gap-2">
                        <Tag className="w-4 h-4" />
                        Category
                      </h4>
                      <p className="text-lg font-semibold text-emerald-400">{analysis.contentCategory}</p>
                    </div>
                    <div className="bg-white/5 border border-white/10 p-6 rounded-2xl">
                      <h4 className="text-xs font-bold uppercase tracking-widest text-white/40 mb-2 flex items-center gap-2">
                        <Users className="w-4 h-4" />
                        Target Audience
                      </h4>
                      <p className="text-lg font-semibold text-emerald-400">{analysis.audienceType}</p>
                    </div>
                    <div className="bg-white/5 border border-white/10 p-6 rounded-2xl flex flex-col items-center justify-center">
                      <h4 className="text-xs font-bold uppercase tracking-widest text-white/40 mb-4 flex items-center gap-2 self-start">
                        <Sparkles className="w-4 h-4" />
                        Viral Potential
                      </h4>
                      <CircularProgress 
                        percentage={analysis.viralProbability} 
                        label={getRatingLabel(analysis.viralProbability)} 
                      />
                    </div>
                  </div>

                  <div className="bg-white/5 border border-white/10 p-8 rounded-3xl space-y-8">
                    <ExpandableSection title="Topic Summary">
                      <p className="text-white/80 leading-relaxed">{analysis.topicSummary}</p>
                    </ExpandableSection>

                    <ExpandableSection title="Engagement Insights">
                      <p className="text-white/80 leading-relaxed">{analysis.engagementAnalysis}</p>
                    </ExpandableSection>

                    <ExpandableSection title="SEO Keywords">
                      <div className="flex flex-wrap gap-2">
                        {analysis.seoKeywords.map((keyword, i) => (
                          <span 
                            key={i}
                            className="px-3 py-1.5 bg-white/5 border border-white/10 rounded-lg text-xs text-white/60 hover:border-emerald-500/50 hover:text-emerald-400 transition-colors cursor-default"
                          >
                            #{keyword}
                          </span>
                        ))}
                      </div>
                    </ExpandableSection>
                  </div>
                </motion.div>
              ) : loading ? (
                <div className="h-full min-h-[400px] rounded-3xl bg-white/5 border border-white/10 flex flex-col items-center justify-center p-12 text-center">
                  <div className="relative mb-8">
                    <div className="absolute inset-0 bg-emerald-500 blur-2xl opacity-20 animate-pulse" />
                    <Loader2 className="w-16 h-16 text-emerald-500 animate-spin relative" />
                  </div>
                  <h3 className="text-xl font-bold mb-2">Gemini is thinking...</h3>
                  <p className="text-white/40 max-w-xs">
                    Analyzing video content, metadata, and engagement patterns to generate your report.
                  </p>
                </div>
              ) : (
                <div className="h-full min-h-[400px] rounded-3xl bg-white/5 border border-dashed border-white/10 flex flex-col items-center justify-center p-12 text-center text-white/20">
                  <Sparkles className="w-12 h-12 mb-4 opacity-10" />
                  <p className="text-sm">Enter a video URL to start the AI analysis</p>
                </div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-7xl mx-auto px-4 py-12 border-t border-white/5 mt-12">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-2 text-white/20">
            <Youtube className="w-4 h-4" />
            <span className="text-xs font-medium uppercase tracking-widest">AI YouTube Analyzer</span>
          </div>
          <p className="text-xs text-white/20">
            © {new Date().getFullYear()} Built with Gemini AI & YouTube Data API
          </p>
        </div>
      </footer>
    </div>
  );
}
