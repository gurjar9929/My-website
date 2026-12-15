import { motion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { Search, LayoutTemplate, PenTool, Code, TestTube2, Rocket, LifeBuoy } from "lucide-react";

const steps = [
  { icon: Search, title: "Discovery", desc: "Understanding your goals, audience, and project requirements to lay a solid foundation." },
  { icon: LayoutTemplate, title: "Planning", desc: "Creating wireframes and mapping out the site architecture for optimal user flow." },
  { icon: PenTool, title: "Design", desc: "Crafting pixel-perfect, highly aesthetic UI designs using Figma before any code is written." },
  { icon: Code, title: "Development", desc: "Translating designs into clean, semantic, and highly performant frontend code." },
  { icon: TestTube2, title: "Testing", desc: "Rigorous cross-browser testing and performance optimization across all devices." },
  { icon: Rocket, title: "Launch", desc: "Deploying the site to production with SEO best practices and analytic integrations." },
  { icon: LifeBuoy, title: "Support", desc: "Ongoing maintenance, updates, and technical support to keep everything running smoothly." },
];

export function Process() {
  const containerRef = useRef(null);
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start center", "end center"]
  });

  const scaleY = useTransform(scrollYProgress, [0, 1], [0, 1]);

  return (
    <section id="process" className="py-24 lg:py-32 px-6 relative z-10 bg-muted/30 overflow-x-clip">
      <div className="max-w-7xl mx-auto">
        <motion.div
          initial={{ y: 30, opacity: 0 }}
          whileInView={{ y: 0, opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="text-center max-w-2xl mx-auto mb-20"
        >
          <h3 className="text-sm uppercase tracking-widest font-medium text-primary mb-4">Workflow</h3>
          <h2 className="text-4xl md:text-5xl font-black tracking-tighter">How I bring ideas to life</h2>
        </motion.div>

        <div className="relative max-w-4xl mx-auto" ref={containerRef}>
          {/* Track background */}
          <div className="absolute left-[28px] md:left-1/2 top-0 bottom-0 w-[2px] bg-border md:-translate-x-1/2" />
          
          {/* Animated fill line */}
          <motion.div 
            className="absolute left-[28px] md:left-1/2 top-0 bottom-0 w-[2px] bg-primary md:-translate-x-1/2 origin-top"
            style={{ scaleY }}
          />

          <div className="flex flex-col gap-12 lg:gap-0 relative z-10">
            {steps.map((step, idx) => {
              const isEven = idx % 2 === 0;
              
              return (
                <div key={step.title} className={`relative flex flex-col md:flex-row items-start md:items-center ${isEven ? "md:justify-start" : "md:justify-end"}`}>
                  
                  {/* Center Node */}
                  <div className="absolute left-0 md:left-1/2 w-14 h-14 rounded-full bg-background border-4 border-border md:-translate-x-1/2 flex items-center justify-center z-10 shadow-sm">
                    <div className="w-10 h-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                      <step.icon className="w-4 h-4" />
                    </div>
                  </div>

                  {/* Content Card */}
                  <motion.div
                    initial={{ opacity: 0, x: isEven ? -30 : 30 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, margin: "-100px" }}
                    transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                    className={`w-full md:w-1/2 pl-20 md:pl-0 ${isEven ? "md:pr-16 text-left md:text-right" : "md:pl-16 text-left"}`}
                  >
                    <div className="glass-card p-8 rounded-3xl group relative overflow-hidden transition-all hover:border-primary/30">
                      <div className="absolute top-0 w-full h-1 left-0 bg-gradient-to-r from-transparent via-primary/50 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                      
                      <div className="text-6xl font-black text-muted-foreground/5 absolute top-4 right-6 group-hover:scale-110 transition-transform select-none pointer-events-none">
                        0{idx + 1}
                      </div>
                      
                      <h3 className="text-2xl font-bold mb-3 relative z-10 group-hover:text-primary transition-colors">{step.title}</h3>
                      <p className="text-muted-foreground font-light leading-relaxed relative z-10">
                        {step.desc}
                      </p>
                    </div>
                  </motion.div>

                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}