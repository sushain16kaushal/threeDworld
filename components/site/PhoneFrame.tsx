/**
 * A phone outline like the one in the logo: thin metal edge with a neon rim, punch-hole
 * camera. The screen (children) is 9:19.5, like most current phones.
 */
export default function PhoneFrame({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`relative aspect-[9/19.5] rounded-[14%/6.5%] bg-linear-to-br from-[#5b6dff] via-[#2a2a6e] to-[#c04cf0] p-[2.2%] shadow-[0_0_60px_-10px_rgb(91_109_255/0.7),0_0_120px_-20px_rgb(192_76_240/0.55)] ${className ?? ""}`}
    >
      <div className="relative h-full w-full overflow-hidden rounded-[12.5%/5.8%] bg-black ring-1 ring-black">
        {children}
        {/* Punch-hole camera */}
        <span className="pointer-events-none absolute top-[2.2%] left-1/2 aspect-square w-[4.2%] -translate-x-1/2 rounded-full bg-black ring-1 ring-white/10" />
      </div>
      {/* Side buttons */}
      <span className="absolute top-[18%] -right-[1.2%] h-[9%] w-[1.4%] rounded-r bg-[#7b5cf6]" />
      <span className="absolute top-[30%] -right-[1.2%] h-[5%] w-[1.4%] rounded-r bg-[#7b5cf6]" />
    </div>
  );
}
