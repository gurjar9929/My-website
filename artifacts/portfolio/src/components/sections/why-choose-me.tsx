import { motion } from "framer-motion";
import { Shield, Zap, Globe, Code2, Search, HeartHandshake, Check } from "lucide-react";

const reasons = [
  { icon: Shield, title: "Premium Aesthetics", desc: "Design that builds trust and authority instantly." },
  { icon: Zap, title: "Lightning Fast", desc: "Optimized for core web vitals and instantaneous load times." },
  { icon: Globe, title: "Flawlessly Responsive", desc: "Pixel-perfect rendering across every screen size." },
  { icon: Code2, title: "Clean Architecture", desc: "Maintainable, scalable, and semantic codebases." },
  { icon: Search, title: "SEO Optimized", desc: "Built with best practices to rank higher on Google." },
  { icon: HeartHandshake, title: "Dedicated Support", desc: "Reliable post-launch maintenance and communication." },
];

export function WhyChooseMe() {
  return (
    <section id="why-choose-me" className="py-24 lg:py-32 px-6 relative z-10 bg-[#050505] text-white overflow-hidden border-y border-[#292929]">
      {/* Radial Gradient Background */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white/5 via-transparent to-transparent pointer-events-none" />
      <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-16 lg:gap-12 relative z-10">
        
        {/* Left Col */}
        <motion.div
          initial={{ y: 30, opacity: 0 }}
          whileInView={{ y: 0, opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-5"
        >
          <h3 className="text-sm uppercase tracking-widest font-medium text-accent mb-4">Value Proposition</h3>
          <h2 className="text-4xl md:text-5xl font-black tracking-tighter mb-8 text-white">Why Partner With Me</h2>
          
          <p className="text-lg font-light text-white/70 mb-10 leading-relaxed">
            I don't just build websites; I build digital assets that generate ROI. Working with me means you get agency-level quality with the agility and direct communication of a dedicated freelancer.
          </p>

          <ul className="flex flex-col gap-5">
            {["100% Client Satisfaction", "On-Time Delivery", "Post-Launch Support"].map((item) => (
              <li key={item} className="flex items-center gap-4 text-lg font-medium text-white">
                <div className="w-8 h-8 rounded-full bg-accent/20 text-accent flex items-center justify-center flex-shrink-0">
                  <Check className="w-4 h-4" />
                </div>
                {item}
              </li>
            ))}
          </ul>
        </motion.div>

        {/* Right Col */}
        <div className="lg:col-span-7 grid sm:grid-cols-2 gap-6">
          {reasons.map((reason, idx) => (
            <motion.div
              key={reason.title}
              initial={{ y: 30, opacity: 0 }}
              whileInView={{ y: 0, opacity: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8, delay: idx * 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="bg-[#171717] border border-[#292929] p-8 rounded-[2rem] hover:border-[#F15A24]/60 hover:shadow-[0_0_30px_rgba(241,90,36,0.08)] group transition-all"
            >
              <div className="w-14 h-14 rounded-2xl bg-white/5 flex items-center justify-center text-accent mb-6 group-hover:scale-110 transition-transform border-t-[1px] border-r-[1px] border-b-[1px] border-l-[1px]">
                <reason.icon className="w-7 h-7" />
              </div>
              <h3 className="text-xl font-bold mb-3 text-white">{reason.title}</h3>
              <p className="text-white/60 font-light leading-relaxed">{reason.desc}</p>
            </motion.div>
          ))}
        </div>

      </div>
    </section>
  );
}