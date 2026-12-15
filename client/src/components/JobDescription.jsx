const DESCRIPTION_SECTIONS = [
  ['Overview', 'description'],
  ['Responsibilities', 'responsibilities'],
  ['Skills / Experience', 'requirements'],
  ['Benefits / Other Details', 'benefits'],
];

export function JobDescription({ job }) {
  const sections = DESCRIPTION_SECTIONS
    .map(([label, field]) => [label, job[field]?.trim()])
    .filter(([, content]) => content);

  if (job.jobSector === 'it') {
    sections.unshift(['IT Role', job.itRole || job.typeOfWork]);
    if (job.technologySkills?.length) {
      sections.push(['Technology Skills', job.technologySkills.join(', ')]);
    }
    if (job.requiredExperience) {
      sections.push(['Required Experience', job.requiredExperience]);
    }
  }

  if (sections.length === 0) return null;

  return (
    <details className="job-description">
      <summary>Job description</summary>
      <div className="job-description-content stack-sm">
        {sections.map(([label, content]) => (
          <div key={label} className="job-description-section">
            <strong>{label}</strong>
            <p>{content}</p>
          </div>
        ))}
      </div>
    </details>
  );
}
