interface ProgressBarProps {
  totalSteps?: number;
  currentIndex?: number;
}

export default function ProgressBar({ totalSteps = 3, currentIndex = 0 }: ProgressBarProps) {
  return (
    <>
      <div className="bg-border fixed left-0 right-0 top-0 z-10 h-[2px]">
        <div
          className="bg-text-primary h-full transition-all duration-500 ease-out"
          style={{ width: `${((currentIndex + 1) / totalSteps) * 100}%` }}
        />
      </div>
      <div className="relative z-[1] flex justify-center gap-1.5 pb-4 pt-14">
        {Array.from({ length: totalSteps }).map((_, i) => (
          <div
            key={i}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              i === currentIndex
                ? 'bg-text-primary w-6'
                : i < currentIndex
                  ? 'bg-text-tertiary w-1.5'
                  : 'bg-border w-1.5'
            }`}
          />
        ))}
      </div>
    </>
  );
}
