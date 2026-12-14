import { motion, useScroll } from "framer-motion";
import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { Hero } from "@/components/sections/hero";
import { About } from "@/components/sections/about";
import { Services } from "@/components/sections/services";
import { Portfolio } from "@/components/sections/portfolio";
import { Skills } from "@/components/sections/skills";
import { Process } from "@/components/sections/process";
import { WhyChooseMe } from "@/components/sections/why-choose-me";
import { Testimonials } from "@/components/sections/testimonials";
import { FAQ } from "@/components/sections/faq";
import { Contact } from "@/components/sections/contact";

export default function Home() {
  const { scrollYProgress, scrollY } = useScroll();
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    return scrollY.onChange((latest) => {
      setShowBackToTop(latest > 800);
    });
  }, [scrollY]);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="relative bg-background min-h-screen">
      {/* Global scroll progress bar */}
      <motion.div 
        className="fixed top-0 left-0 right-0 h-1 bg-accent origin-left z-[100]"
        style={{ scaleX: scrollYProgress }}
      />
      
      <Navbar />

      <main>
        <Hero />
        <About />
        <Services />
        <Portfolio />
        <Skills />
        <Process />
        <WhyChooseMe />
        <Testimonials />
        <FAQ />
        <Contact />
      </main>

      <Footer />

      {/* Back to Top button */}
      <motion.button
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: showBackToTop ? 1 : 0, y: showBackToTop ? 0 : 20, pointerEvents: showBackToTop ? "auto" : "none" }}
        transition={{ duration: 0.3 }}
        onClick={scrollToTop}
        className="fixed bottom-8 right-8 z-[90] w-12 h-12 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-2xl hover:scale-110 transition-transform outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-background"
        data-testid="button-back-to-top"
        aria-label="Back to top"
      >
        <ArrowUp className="w-5 h-5" />
      </motion.button>
    </div>
  );
}