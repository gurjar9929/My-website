import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Minus } from "lucide-react";

const faqs = [
  {
    q: "What types of websites do you design and develop?",
    a: "I specialize in a wide range of websites including business websites, e-commerce platforms, landing pages, portfolio sites, real estate websites, restaurant sites, school and education portals, and SaaS products. I work with both React/Next.js and WordPress/Elementor stacks."
  },
  {
    q: "Do you provide responsive, mobile-friendly designs?",
    a: "Absolutely. Every website I build is fully responsive and tested across all major devices and browsers — from mobile to 4K monitors. Mobile-first design is at the core of my development process."
  },
  {
    q: "Can you convert my Figma or PSD designs into code?",
    a: "Yes, pixel-perfect Figma-to-code conversion is one of my core services. I can convert any design file into a fully functional, responsive website using React, Next.js, HTML/CSS, or WordPress."
  },
  {
    q: "How do you handle website performance and speed?",
    a: "Performance is non-negotiable. I implement lazy loading, code splitting, image optimization, and Lighthouse best practices to ensure every site scores 90+ on Core Web Vitals. Fast sites rank better and convert better."
  },
  {
    q: "Do you offer website maintenance after launch?",
    a: "Yes, I offer ongoing maintenance packages that include security updates, content changes, bug fixes, performance monitoring, and feature additions. I'm available for both one-time fixes and long-term partnerships."
  },
  {
    q: "Are your websites SEO-friendly?",
    a: "Every site I build includes semantic HTML, proper heading hierarchy, clean URL structures, fast load times, mobile responsiveness, and meta tags — all foundational to good SEO. I can also integrate advanced SEO plugins and structured data."
  }
];

export function FAQ() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const toggle = (index: number) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <section id="faq" className="py-24 lg:py-32 px-6 relative z-10">
      <div className="max-w-4xl mx-auto">
        <motion.div
          initial={{ y: 30, opacity: 0 }}
          whileInView={{ y: 0, opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="text-center mb-16"
        >
          <h3 className="text-sm uppercase tracking-widest font-medium text-primary mb-4">Common Questions</h3>
          <h2 className="text-4xl md:text-5xl font-black tracking-tighter">Frequently Asked Questions</h2>
        </motion.div>

        <div className="flex flex-col gap-4">
          {faqs.map((faq, idx) => {
            const isOpen = openIndex === idx;
            return (
              <motion.div
                key={idx}
                initial={{ y: 20, opacity: 0 }}
                whileInView={{ y: 0, opacity: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, delay: idx * 0.1, ease: [0.16, 1, 0.3, 1] }}
                className={`border rounded-[1.5rem] overflow-hidden transition-all duration-300 ${
                  isOpen ? "bg-muted/30 border-primary/20 shadow-md" : "bg-transparent border-border"
                }`}
              >
                <button
                  onClick={() => toggle(idx)}
                  className="w-full text-left p-6 md:p-8 flex items-center justify-between gap-4 outline-none"
                  aria-expanded={isOpen}
                >
                  <span className={`text-lg md:text-xl font-bold transition-colors ${isOpen ? "text-primary" : "text-foreground"}`}>
                    {faq.q}
                  </span>
                  <div className={`w-10 h-10 flex-shrink-0 rounded-full flex items-center justify-center transition-colors ${
                    isOpen ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
                  }`}>
                    {isOpen ? <Minus className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
                  </div>
                </button>
                
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.3, ease: "easeInOut" }}
                    >
                      <div className="px-6 md:px-8 pb-8 pt-0 text-muted-foreground font-light leading-relaxed">
                        {faq.a}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}