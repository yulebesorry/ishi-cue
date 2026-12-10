/**
 * Privacy note. Ishi Q runs entirely in the browser — there is no backend that
 * receives user data — so this modal states plainly what is (and isn't) done
 * with your information. Keep it accurate: if the data flow ever changes (e.g.
 * a real API or analytics is added), update the copy here to match.
 */

import type { ReactNode, FC } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldCheck, X, ExternalLink } from 'lucide-react';

interface PrivacyModalProps {
  isOpen: boolean;
  onClose: () => void;
  isDarkMode: boolean;
}

const REPO_URL = 'https://github.com/yulebesorry/ishi-cue';

const POINTS: { title: string; body: ReactNode }[] = [
  {
    title: 'Everything runs in your browser',
    body: 'Ishi Q is a static web app. There is no account, no sign-in, and no server that receives what you do here. The color math runs on your own device.',
  },
  {
    title: 'Your images and camera never leave your device',
    body: 'In Vision Lens, the picture you drop, paste, or open, and the live camera view, are recolored and named right in the browser. Nothing is uploaded or recorded, and anything you download keeps its true colors.',
  },
  {
    title: 'What is saved, and where',
    body: 'Your vision profile and preferences (type, severity, patterns, contrast, mode) are stored in your browser’s local storage on this device only. Clearing your browser data removes them. No cookies are used to track you.',
  },
  {
    title: 'No analytics, no tracking',
    body: 'The app adds no analytics, no tracking pixels, and no third-party trackers to your browser. Nothing you do is profiled or sold.',
  },
  {
    title: 'The browser extension',
    body: 'The Vision Assist extension applies the correction to web pages locally and sends no page content anywhere. Your settings sync through your own browser account (chrome.storage.sync) so they follow you across your signed-in browsers — that is settings only, not your browsing. You can switch the filter off per site.',
  },
  {
    title: 'Hosting',
    body: 'The site is served as static files by Netlify. Like any website, the host may keep standard server logs such as your IP address and request time. Ishi Q itself collects nothing.',
  },
];

export const PrivacyModal: FC<PrivacyModalProps> = ({ isOpen, onClose, isDarkMode }) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className={`relative w-full max-w-2xl ${isDarkMode ? 'bg-[#111111]' : 'bg-white'} rounded-none retro-shadow border border-zinc-800 overflow-hidden flex flex-col max-h-[90vh]`}
          >
            <div className={`p-6 border-b border-zinc-800 flex items-center justify-between ${isDarkMode ? 'bg-[#1a1a1a]' : 'bg-gray-50/50'}`}>
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 ${isDarkMode ? 'bg-zinc-800 text-white' : 'bg-zinc-100 text-zinc-900'} rounded-none border border-zinc-800 flex items-center justify-center`}>
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <h2 className={`text-xl font-bold ${isDarkMode ? 'text-white' : 'text-zinc-900'}`}>Privacy</h2>
                  <p className={`text-xs ${isDarkMode ? 'text-gray-400' : 'text-gray-500'}`}>The short version: your data stays on your device.</p>
                </div>
              </div>
              <button
                onClick={onClose}
                aria-label="Close"
                className={`p-2 ${isDarkMode ? 'hover:bg-zinc-800 text-white' : 'hover:bg-gray-200 text-zinc-900'} rounded-none transition-colors`}
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-8 space-y-5">
              {POINTS.map((p) => (
                <div key={p.title} className="space-y-1.5">
                  <h3 className={`text-[11px] font-black uppercase tracking-widest ${isDarkMode ? 'text-zinc-100' : 'text-zinc-900'}`}>{p.title}</h3>
                  <p className={`text-sm leading-relaxed ${isDarkMode ? 'text-stone-300' : 'text-[#2C2418]'}`}>{p.body}</p>
                </div>
              ))}

              <div className="pt-2">
                <a
                  href={REPO_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-none border border-zinc-800 text-[11px] font-bold uppercase tracking-widest transition-colors ${
                    isDarkMode ? 'bg-[#2A241E] text-stone-200 hover:bg-[#2855A8] hover:text-white hover:border-[#2855A8]' : 'bg-stone-100 text-[#2C2418] hover:bg-[#2855A8] hover:text-white hover:border-[#2855A8]'
                  }`}
                >
                  <ExternalLink size={13} />
                  Read the source on GitHub
                </a>
              </div>

              <p className={`text-[10px] pt-1 ${isDarkMode ? 'text-stone-500' : 'text-stone-500'}`}>
                Ishi Q is open source, so these claims can be verified rather than taken on trust.
              </p>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
