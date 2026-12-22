/**
 * A plain modern phone: dark metal edge, punch-hole camera. The screen (children) is 9:19.5,
 * like most current phones.
 */
export default function PhoneFrame({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`relative aspect-[9/19.5] rounded-[14%/6.5%] bg-linear-to-br from-[#3a3633] via-[#161412] to-[#2c2826] p-[2.2%] shadow-[0_30px_60px_-20px_rgb(0_0_0/0.55),0_12px_24px_-12px_rgb(0_0_0/0.4)] ${className ?? ""}`}
    >
      <div className="relative h-full w-full overflow-hidden rounded-[12.5%/5.8%] bg-black ring-1 ring-black">
        {children}
        {/* Punch-hole camera */}
        <span className="pointer-events-none absolute top-[2.2%] left-1/2 aspect-square w-[4.2%] -translate-x-1/2 rounded-full bg-black ring-1 ring-white/10" />
      </div>
      {/* Side buttons */}
      <span className="absolute top-[18%] -right-[1.2%] h-[9%] w-[1.4%] rounded-r bg-[#2c2826]" />
      <span className="absolute top-[30%] -right-[1.2%] h-[5%] w-[1.4%] rounded-r bg-[#2c2826]" />
    </div>
  );
}
