"use client";

import { AnimatePresence, motion } from "framer-motion";

export function Modal({ open, onClose, children, tone = "light", wide = false }: { open: boolean; onClose: () => void; children: React.ReactNode; tone?: "light" | "dark"; wide?: boolean }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            className={`pb-safe max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl p-6 sm:rounded-3xl ${wide ? "sm:max-w-2xl" : "sm:max-w-md"} ${
              tone === "dark" ? "bg-night-800 text-pearl" : "bg-paper text-ink"
            }`}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: "spring", damping: 26, stiffness: 300 }}
            onClick={(e) => e.stopPropagation()}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
