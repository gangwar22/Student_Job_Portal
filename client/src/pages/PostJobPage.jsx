import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Briefcase, CheckCircle2, Crosshair, MapPin, Save } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  WORK_TYPES,
  formatDate,
  formatEmploymentType,
  formatWageUnit,
  searchAreaCoordinates,
} from '../utils/locations';
import {
  IT_EXPERIENCE_OPTIONS,
  IT_TECHNOLOGY_OPTIONS,
} from '../utils/itJobs';
import { SKILL_OPTIONS } from '../utils/skills';

const TIMING_PRESETS = ['9 AM - 6 PM', '9 AM - 5 PM', '10 AM - 7 PM', '8 AM - 2 PM', 'Flexible'];

function todayIsoDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function PostJobPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const navigate = useNavigate();
  const { user } = useAuth();

  const [typeOfWork, setTypeOfWork] = useState('Cook');
  const [customWork, setCustomWork] = useState('');
  const [jobSector, setJobSector] = useState('general');
  const [itRole, setItRole] = useState('');
  const [technologySkills, setTechnologySkills] = useState([]);
  const [customTechnologySkill, setCustomTechnologySkill] = useState('');
  const [requiredExperience, setRequiredExperience] = useState('');
  const [description, setDescription] = useState('');
  const [responsibilities, setResponsibilities] = useState('');
  const [requirements, setRequirements] = useState('');
  const [benefits, setBenefits] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState(12.9716);
  const [lng, setLng] = useState(77.6412);
  const [locationResolved, setLocationResolved] = useState(false);
  const [locationStatus, setLocationStatus] = useState('');
  const [resolvingLocation, setResolvingLocation] = useState(false);
  const [wageAmount, setWageAmount] = useState('600');
  const [wageUnit, setWageUnit] = useState('per_month');
  const [employmentType, setEmploymentType] = useState('full_time');
  const [workingHoursPerDay, setWorkingHoursPerDay] = useState('');
  const [workingDaysPerWeek, setWorkingDaysPerWeek] = useState('');
  const [timing, setTiming] = useState('9 AM - 6 PM');
  const [jobDate, setJobDate] = useState(todayIsoDate());
  const [duration, setDuration] = useState('');
  const [durationUnit, setDurationUnit] = useState('months');
  const [durationValue, setDurationValue] = useState('');

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const availableSkills = [
    ...new Map(
      [...SKILL_OPTIONS, ...(user?.skills || [])].map((skill) => [
        skill.trim().toLowerCase(),
        skill.trim(),
      ])
    ).values(),
  ];
  const availableTechnologySkills = [
    ...new Set([...IT_TECHNOLOGY_OPTIONS, ...technologySkills]),
  ];

  const toggleTechnologySkill = (skill) => {
    if (!technologySkills.includes(skill) && technologySkills.length >= 20) {
      setError('You can add up to 20 technology skills.');
      return;
    }
    setTechnologySkills((current) =>
      current.includes(skill)
        ? current.filter((item) => item !== skill)
        : [...current, skill]
    );
    setError('');
  };

  const handleAddCustomTechnologySkill = () => {
    const clean = customTechnologySkill.trim();
    if (!clean) return;
    if (clean.length > 60) {
      setError('Technology skills must be 60 characters or fewer.');
      return;
    }
    if (technologySkills.length >= 20) {
      setError('You can add up to 20 technology skills.');
      return;
    }
    if (technologySkills.some((skill) => skill.toLowerCase() === clean.toLowerCase())) {
      setCustomTechnologySkill('');
      return;
    }
    setTechnologySkills((current) => [...current, clean]);
    setCustomTechnologySkill('');
    setError('');
  };

  const addSkillToRequirements = (skill) => {
    setRequirements((current) => {
      const selectedSkills = current
        .split(/[,\n]/)
        .map((item) => item.trim().toLowerCase());
      if (selectedSkills.includes(skill.toLowerCase())) return current;
      return `${current.trim()}${current.trim() ? ', ' : ''}${skill}`;
    });
  };

  useEffect(() => {
    if (!id) return;
    apiRequest(`/jobs/${id}`)
      .then((data) => {
        const j = data.job;
        setJobSector(j.jobSector || 'general');
        setItRole(j.itRole || '');
        setTechnologySkills(j.technologySkills || []);
        setRequiredExperience(j.requiredExperience || '');
        if (WORK_TYPES.includes(j.typeOfWork)) {
          setTypeOfWork(j.typeOfWork);
        } else {
          setTypeOfWork('Other');
          setCustomWork(j.typeOfWork);
        }
        setDescription(j.description || '');
        setResponsibilities(j.responsibilities || '');
        setRequirements(j.requirements || '');
        setBenefits(j.benefits || '');
        setAddress(j.address || '');
        setEmploymentType(j.employmentType || 'full_time');
        setWorkingHoursPerDay(
          j.workingHoursPerDay !== null && j.workingHoursPerDay !== undefined
            ? String(j.workingHoursPerDay)
            : ''
        );
        setWorkingDaysPerWeek(
          j.workingDaysPerWeek !== null && j.workingDaysPerWeek !== undefined
            ? String(j.workingDaysPerWeek)
            : ''
        );
        if (j.location?.coordinates?.length === 2) {
          setLng(j.location.coordinates[0]);
          setLat(j.location.coordinates[1]);
          setLocationResolved(true);
        }
        setWageAmount(String(j.wageAmount));
        setWageUnit(j.wageUnit);
        setTiming(j.timing);
        setJobDate(j.jobDate ? j.jobDate.slice(0, 10) : todayIsoDate());
        setDuration(j.duration || '');
        if (j.durationDays) {
          setDurationUnit('days');
          setDurationValue(String(j.durationDays));
        } else if (j.durationMonths) {
          setDurationUnit('months');
          setDurationValue(String(j.durationMonths));
        } else {
          const dayMatch = String(j.duration || '').match(/^(\d+)\s+days?$/i);
          const monthMatch = String(j.duration || '').match(/^(\d+)\s+months?$/i);
          if (dayMatch) {
            setDurationUnit('days');
            setDurationValue(dayMatch[1]);
          } else if (monthMatch) {
            setDurationUnit('months');
            setDurationValue(monthMatch[1]);
          } else {
            setDurationUnit('months');
            setDurationValue('');
          }
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  const handleResolveCompanyAddress = async () => {
    if (!address.trim()) {
      setError('Enter the company address first.');
      return;
    }
    setError('');
    setLocationStatus('');
    setResolvingLocation(true);
    try {
      const results = await searchAreaCoordinates(address);
      if (results[0]) {
        setLat(Number(results[0].lat.toFixed(5)));
        setLng(Number(results[0].lng.toFixed(5)));
        setLocationResolved(true);
        setLocationStatus(`Address matched: ${results[0].label.split(',').slice(0, 3).join(', ')}`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setResolvingLocation(false);
    }
  };

  const handleUseCurrentGps = () => {
    setError('');
    setLocationStatus('');
    if (!navigator.geolocation) {
      setError('GPS is unavailable in this browser.');
      return;
    }
    setResolvingLocation(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(5));
        const nextLng = Number(pos.coords.longitude.toFixed(5));
        setLat(nextLat);
        setLng(nextLng);
        setLocationResolved(true);
        setLocationStatus(`GPS pinned (${nextLat}, ${nextLng})`);
        setResolvingLocation(false);
      },
      () => {
        setError('Could not read GPS location. Allow location permission or click Find Location.');
        setResolvingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const finalWork =
      jobSector === 'it'
        ? itRole.trim()
        : typeOfWork === 'Other'
          ? customWork.trim()
          : typeOfWork;
    if (!finalWork) {
      setError(jobSector === 'it' ? 'Enter the IT job role or title.' : 'Please select or enter the type of work.');
      return;
    }
    if (jobSector === 'it' && technologySkills.length === 0) {
      setError('Select or add at least one technology skill for this IT job.');
      return;
    }
    if (jobSector === 'it' && !requiredExperience) {
      setError('Select the required experience for this IT job.');
      return;
    }
    const wageNum = Number(wageAmount);
    if (Number.isNaN(wageNum) || wageNum <= 0) {
      setError('Wage must be a positive number.');
      return;
    }
    if (jobDate < todayIsoDate()) {
      setError('Job date cannot be in the past.');
      return;
    }
    if (!address.trim()) {
      setError('Enter the company address.');
      return;
    }
    if (!durationValue && !isEditing) {
      setError(`Enter the job duration in ${durationUnit}.`);
      return;
    }

    const parsedDurationValue = Number(durationValue);
    if (
      durationValue &&
      (!Number.isInteger(parsedDurationValue) || parsedDurationValue < 1)
    ) {
      setError(`Duration must be a whole number of ${durationUnit}.`);
      return;
    }

    const parsedHours = workingHoursPerDay === '' ? null : Number(workingHoursPerDay);
    if (parsedHours !== null && (Number.isNaN(parsedHours) || parsedHours < 0.5 || parsedHours > 24)) {
      setError('Working hours per day must be between 0.5 and 24.');
      return;
    }

    const parsedDaysPerWeek = workingDaysPerWeek === '' ? null : Number(workingDaysPerWeek);
    if (
      parsedDaysPerWeek !== null &&
      (!Number.isInteger(parsedDaysPerWeek) || parsedDaysPerWeek < 1 || parsedDaysPerWeek > 7)
    ) {
      setError('Working days per week must be a whole number between 1 and 7.');
      return;
    }

    setSaving(true);
    try {
      let submitLat = lat;
      let submitLng = lng;

      if (!locationResolved) {
        const matches = await searchAreaCoordinates(address.trim());
        submitLat = Number(matches[0].lat.toFixed(5));
        submitLng = Number(matches[0].lng.toFixed(5));
      }

      const durationLabel =
        durationUnit === 'days'
          ? parsedDurationValue === 1
            ? 'day'
            : 'days'
          : parsedDurationValue === 1
            ? 'month'
            : 'months';

      const payload = {
        typeOfWork: finalWork,
        jobSector,
        itRole: jobSector === 'it' ? finalWork : '',
        technologySkills: jobSector === 'it' ? technologySkills : [],
        requiredExperience: jobSector === 'it' ? requiredExperience : '',
        description,
        responsibilities,
        requirements,
        benefits,
        address,
        lat: submitLat,
        lng: submitLng,
        wageAmount: wageNum,
        wageUnit,
        employmentType,
        workingHoursPerDay: parsedHours,
        workingDaysPerWeek: parsedDaysPerWeek,
        timing,
        jobDate,
        duration: durationValue
          ? `${parsedDurationValue} ${durationLabel}`
          : duration,
        durationDays: durationValue
          ? durationUnit === 'days'
            ? parsedDurationValue
            : null
          : undefined,
        durationMonths: durationValue
          ? durationUnit === 'months'
            ? parsedDurationValue
            : null
          : undefined,
      };
      if (isEditing) {
        await apiRequest(`/jobs/${id}`, { method: 'PATCH', body: payload });
      } else {
        await apiRequest('/jobs', { method: 'POST', body: payload });
      }
      navigate('/recruiter');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: 36 }}>
        <p className="muted">Loading job details...</p>
      </div>
    );
  }

  return (
    <div className="page-container-narrow stack-lg" style={{ margin: '0 auto' }}>
      <div className="row-between">
        <div>
          <h1 className="page-title">{isEditing ? 'Edit Job Posting' : 'Post a Job'}</h1>
          <p className="muted">Describe the work clearly — nearby workers will see it immediately.</p>
        </div>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate(-1)}>
          <ArrowLeft size={15} /> Back
        </button>
      </div>

      <form className="stack-lg" onSubmit={handleSubmit}>
        <section className="recruiter-step-card">
          <div className="recruiter-step-header">
            <span className="recruiter-step-num">01</span>
            <div>
              <h2 className="section-title">Work Details</h2>
              <p className="caption">Select sector, role title, and what the worker will do.</p>
            </div>
          </div>
          <div className="input-group">
            <span className="input-label">Job Sector</span>
            <div className="recruiter-pill-group">
              <button
                type="button"
                className={`recruiter-pill-btn ${jobSector === 'general' ? 'active' : ''}`}
                onClick={() => setJobSector('general')}
                aria-pressed={jobSector === 'general'}
              >
                General / Non-IT
              </button>
              <button
                type="button"
                className={`recruiter-pill-btn ${jobSector === 'it' ? 'active' : ''}`}
                onClick={() => setJobSector('it')}
                aria-pressed={jobSector === 'it'}
              >
                IT &amp; Technology
              </button>
            </div>
          </div>

          {jobSector === 'it' ? (
            <div className="stack-sm">
              <div className="input-group">
                <label className="input-label" htmlFor="it-role">
                  IT Role / Job Title
                </label>
                <input
                  id="it-role"
                  type="text"
                  className="input"
                  maxLength={80}
                  placeholder="e.g. Frontend Developer, IT Support Technician"
                  value={itRole}
                  onChange={(e) => setItRole(e.target.value)}
                  required
                />
              </div>

              <div className="input-group">
                <span className="input-label">Technology Skills</span>
                <span className="caption">Choose relevant technologies or add your own (up to 20).</span>
                <div className="row-wrap">
                  {availableTechnologySkills.map((skill) => (
                    <button
                      key={skill}
                      type="button"
                      className={`chip ${technologySkills.includes(skill) ? 'active' : ''}`}
                      onClick={() => toggleTechnologySkill(skill)}
                      aria-pressed={technologySkills.includes(skill)}
                    >
                      {skill}
                    </button>
                  ))}
                </div>
                <div className="row-wrap">
                  <input
                    type="text"
                    className="input"
                    style={{ flex: '1 1 220px' }}
                    maxLength={60}
                    placeholder="Add another technology or skill"
                    value={customTechnologySkill}
                    onChange={(e) => setCustomTechnologySkill(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomTechnologySkill();
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={handleAddCustomTechnologySkill}
                    disabled={!customTechnologySkill.trim()}
                  >
                    Add skill
                  </button>
                </div>
              </div>

              <div className="input-group">
                <label className="input-label" htmlFor="required-experience">
                  Required Experience
                </label>
                <select
                  id="required-experience"
                  className="select"
                  value={requiredExperience}
                  onChange={(e) => setRequiredExperience(e.target.value)}
                  required
                >
                  <option value="">Select experience level</option>
                  {IT_EXPERIENCE_OPTIONS.map((experience) => (
                    <option key={experience} value={experience}>
                      {experience}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <div className="input-group">
              <span className="input-label">Type of Work</span>
              <div className="row-wrap">
                {[...WORK_TYPES, 'Other'].map((wt) => (
                  <button
                    key={wt}
                    type="button"
                    className={`chip ${typeOfWork === wt ? 'active' : ''}`}
                    onClick={() => setTypeOfWork(wt)}
                  >
                    {wt}
                  </button>
                ))}
              </div>
              {typeOfWork === 'Other' && (
                <input
                  type="text"
                  className="input"
                  placeholder="Enter work type (e.g. Painter, Mason)"
                  value={customWork}
                  onChange={(e) => setCustomWork(e.target.value)}
                  required
                />
              )}
            </div>
          )}

          <div className="input-group">
            <label className="input-label" htmlFor="job-desc">
              Job Overview (Optional)
            </label>
            <textarea
              id="job-desc"
              className="textarea"
              rows={2}
              maxLength={400}
              placeholder="Briefly describe the role"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="input-group">
            <label className="input-label" htmlFor="job-responsibilities">
              Work Responsibilities (Optional)
            </label>
            <textarea
              id="job-responsibilities"
              className="textarea"
              rows={3}
              maxLength={1200}
              placeholder="e.g. Prepare meals, clean the kitchen, and manage ingredients"
              value={responsibilities}
              onChange={(e) => setResponsibilities(e.target.value)}
            />
          </div>

          <div className="input-group">
            <label className="input-label" htmlFor="job-requirements">
              {jobSector === 'it' ? 'Additional Requirements (Optional)' : 'Skills / Experience Required (Optional)'}
            </label>
            <textarea
              id="job-requirements"
              className="textarea"
              rows={3}
              maxLength={1000}
              placeholder={
                jobSector === 'it'
                  ? 'e.g. Strong communication, willingness to learn'
                  : 'e.g. One year of cooking experience; basic Hindi'
              }
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
            />
            {jobSector !== 'it' && (
              <>
                <span className="caption">Select skills to add them to the requirements.</span>
                <div className="row-wrap">
                  {availableSkills.map((skill) => {
                    const isSelected = requirements
                      .split(/[,\n]/)
                      .some((item) => item.trim().toLowerCase() === skill.toLowerCase());
                    return (
                      <button
                        key={skill}
                        type="button"
                        className={`chip ${isSelected ? 'active' : ''}`}
                        onClick={() => addSkillToRequirements(skill)}
                        aria-pressed={isSelected}
                      >
                        {skill}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          <div className="input-group">
            <label className="input-label" htmlFor="job-benefits">
              Benefits / Other Details (Optional)
            </label>
            <textarea
              id="job-benefits"
              className="textarea"
              rows={3}
              maxLength={1000}
              placeholder="e.g. Meals provided, weekly day off, uniform"
              value={benefits}
              onChange={(e) => setBenefits(e.target.value)}
            />
          </div>
        </section>

        <section className="recruiter-step-card">
          <div className="recruiter-step-header">
            <span className="recruiter-step-num">02</span>
            <div>
              <h2 className="section-title">Pay &amp; Schedule</h2>
              <p className="caption">Set daily or monthly pay, schedule hours, and duration.</p>
            </div>
          </div>

          <div className="grid-2" style={{ gap: 14 }}>
            <div className="input-group">
              <label className="input-label" htmlFor="wage-amount">
                Wage (₹)
              </label>
              <input
                id="wage-amount"
                type="number"
                min="1"
                className="input tabular"
                value={wageAmount}
                onChange={(e) => setWageAmount(e.target.value)}
                required
              />
            </div>

            <div className="input-group">
              <span className="input-label">Pay Basis</span>
              <div className="recruiter-pill-group">
                {[
                  ['per_day', 'Per Day'],
                  ['per_month', 'Per Month'],
                  ['per_year', 'Per Year'],
                ].map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    className={`recruiter-pill-btn ${wageUnit === val ? 'active' : ''}`}
                    aria-pressed={wageUnit === val}
                    onClick={() => {
                      setWageUnit(val);
                      if (!durationValue) {
                        setDurationUnit(val === 'per_day' ? 'days' : 'months');
                      }
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {isEditing && !['per_day', 'per_month', 'per_year'].includes(wageUnit) && (
                <span className="caption">Existing legacy rate: {formatWageUnit(wageUnit)}</span>
              )}
            </div>
          </div>

          <div className="grid-3">
            <div className="input-group">
              <span className="input-label">Work Schedule</span>
              <div className="recruiter-pill-group">
                {[
                  ['full_time', 'Full-time'],
                  ['part_time', 'Part-time'],
                ].map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    className={`recruiter-pill-btn ${employmentType === val ? 'active' : ''}`}
                    aria-pressed={employmentType === val}
                    onClick={() => setEmploymentType(val)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="input-group">
              <label className="input-label" htmlFor="working-hours-per-day">
                Hours / Day (Optional)
              </label>
              <input
                id="working-hours-per-day"
                type="number"
                min="0.5"
                max="24"
                step="0.5"
                className="input tabular"
                placeholder={employmentType === 'part_time' ? 'e.g. 4' : 'e.g. 8'}
                value={workingHoursPerDay}
                onChange={(e) => setWorkingHoursPerDay(e.target.value)}
              />
            </div>

            <div className="input-group">
              <label className="input-label" htmlFor="working-days-per-week">
                Days / Week (Optional)
              </label>
              <input
                id="working-days-per-week"
                type="number"
                min="1"
                max="7"
                step="1"
                className="input tabular"
                placeholder="e.g. 6"
                value={workingDaysPerWeek}
                onChange={(e) => setWorkingDaysPerWeek(e.target.value)}
              />
            </div>
          </div>

          <div className="grid-2" style={{ gap: 14 }}>
            <div className="input-group">
              <label className="input-label" htmlFor="job-date">
                Start Date
              </label>
              <input
                id="job-date"
                type="date"
                min={todayIsoDate()}
                className="input"
                value={jobDate}
                onChange={(e) => setJobDate(e.target.value)}
                required
              />
            </div>

            <div className="input-group">
              <label className="input-label" htmlFor="job-duration-value">
                Duration ({durationUnit})
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="job-duration-value"
                  type="number"
                  min="1"
                  step="1"
                  className="input tabular"
                  style={{ flex: 1 }}
                  placeholder={durationUnit === 'days' ? 'e.g. 5' : 'e.g. 6'}
                  value={durationValue}
                  onChange={(e) => setDurationValue(e.target.value)}
                  required={!isEditing || Boolean(durationValue)}
                />
                <div className="segmented" role="group" aria-label="Duration unit">
                  <button
                    type="button"
                    className={`segmented-btn ${durationUnit === 'days' ? 'active' : ''}`}
                    onClick={() => setDurationUnit('days')}
                  >
                    Days
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${durationUnit === 'months' ? 'active' : ''}`}
                    onClick={() => setDurationUnit('months')}
                  >
                    Months
                  </button>
                </div>
              </div>
              {isEditing && duration && !durationValue && (
                <span className="caption">Existing duration: {duration}</span>
              )}
              {Number(wageAmount) > 0 &&
                Number.isInteger(Number(durationValue)) &&
                Number(durationValue) >= 1 &&
                ((wageUnit === 'per_day' && durationUnit === 'days') ||
                  (wageUnit === 'per_month' && durationUnit === 'months')) && (
                  <span className="recruiter-estimate-pill tabular">
                    Estimated total: ₹
                    {(Number(wageAmount) * Number(durationValue)).toLocaleString('en-IN')} for{' '}
                    {durationValue}{' '}
                    {durationUnit === 'days'
                      ? Number(durationValue) === 1
                        ? 'day'
                        : 'days'
                      : Number(durationValue) === 1
                        ? 'month'
                        : 'months'}
                  </span>
                )}
            </div>
          </div>

          <div className="input-group">
            <label className="input-label" htmlFor="job-timing">
              Working Hours / Timing
            </label>
            <input
              id="job-timing"
              type="text"
              className="input"
              placeholder="e.g. 9 AM - 6 PM"
              value={timing}
              onChange={(e) => setTiming(e.target.value)}
              required
            />
            <div className="row-wrap">
              {TIMING_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`chip ${timing === preset ? 'active' : ''}`}
                  onClick={() => setTiming(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="recruiter-step-card">
          <div className="recruiter-step-header">
            <span className="recruiter-step-num">03</span>
            <div>
              <h2 className="section-title">Company Location</h2>
              <p className="caption">
                Add the company name, building, street, locality, city, state, and PIN code.
              </p>
            </div>
          </div>
          <div className="input-group">
            <label className="input-label" htmlFor="job-address">
              Company / Work Address
            </label>
            <textarea
              id="job-address"
              className="textarea"
              rows={3}
              placeholder="Company or shop name, building, street, area, city, state, PIN code"
              value={address}
              onChange={(e) => {
                setAddress(e.target.value);
                setLocationResolved(false);
                setLocationStatus('');
              }}
              required
            />
            <div className="row-wrap">
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={handleResolveCompanyAddress}
                disabled={!address.trim() || resolvingLocation}
              >
                <MapPin size={15} /> {resolvingLocation ? 'Finding...' : 'Find Location'}
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={handleUseCurrentGps}
                disabled={resolvingLocation}
              >
                <Crosshair size={15} /> Use Current GPS
              </button>
              {locationStatus && (
                <span className={locationResolved ? 'recruiter-location-badge' : 'caption'}>
                  {locationResolved && <CheckCircle2 size={14} />}
                  {locationStatus}
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Live Worker Card Preview */}
        <div className="recruiter-preview-card stack-sm">
          <div className="row-between">
            <span className="page-eyebrow">Live preview for nearby workers</span>
            <span className="badge badge-primary">
              <span className="status-pulse" aria-hidden="true" /> Open
            </span>
          </div>
          <div className="recruiter-card-head">
            <div className="recruiter-card-title-group">
              <div className="work-icon-box">
                <Briefcase size={18} />
              </div>
              <div className="stack-xs">
                <div className="recruiter-card-title">
                  {jobSector === 'it'
                    ? itRole.trim() || 'IT Role'
                    : typeOfWork === 'Other'
                      ? customWork.trim() || 'Custom Work'
                      : typeOfWork}
                </div>
                <div className="caption">
                  {formatEmploymentType(employmentType, workingHoursPerDay, workingDaysPerWeek)} •{' '}
                  {timing || 'Timing TBD'} •{' '}
                  {durationValue
                    ? `${durationValue} ${
                        durationUnit === 'days'
                          ? Number(durationValue) === 1
                            ? 'day'
                            : 'days'
                          : Number(durationValue) === 1
                            ? 'month'
                            : 'months'
                      }`
                    : duration || 'Duration TBD'}
                </div>
              </div>
            </div>
            <div className="recruiter-wage-box">
              <div className="wage-display">
                ₹{Number(wageAmount || 0).toLocaleString('en-IN')}
              </div>
              <div className="wage-unit">{formatWageUnit(wageUnit)}</div>
            </div>
          </div>
          <div className="recruiter-address-row">
            <MapPin size={14} color="var(--brand)" style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              {address.trim() || 'Enter company address above'} • Starts {formatDate(jobDate)}
            </span>
          </div>
        </div>

        {error && <div className="alert alert-error">{error}</div>}

        <button type="submit" className="btn btn-primary btn-full" disabled={saving}>
          <Save size={17} />
          {saving ? 'Publishing...' : isEditing ? 'Save Changes' : 'Publish Job'}
        </button>
      </form>
    </div>
  );
}
