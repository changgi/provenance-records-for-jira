// GENERATED FILE — edit data/retention-schedule.json and run `npm run build:data`.
// Sample Functional Retention Schedule (Demonstration Data) · 26 series
export const schedule = {
  "scheduleId": "demogov-frs-1.0",
  "title": "Sample Functional Retention Schedule (Demonstration Data)",
  "jurisdiction": "DemoGov (synthetic federal-style jurisdiction)",
  "authority": "Demo Government — Records Management Office (sample)",
  "version": "1.0",
  "effectiveFrom": "2024-01-01",
  "notice": "This schedule is SYNTHETIC demonstration data shipped with the Provenance app so that every judge can test the app without an external service. It is modelled on real government functional retention schedules but is not the retention schedule of any real organisation. Installers replace it with their own schedule (Settings > Import schedule) before relying on any output.",
  "dispositions": {
    "transfer": "Transfer to the archival authority at the end of the retention period.",
    "destroy": "Destroy at the end of the retention period, subject to approval and no active legal hold.",
    "review": "Review at the end of the retention period; a records officer decides to retain or dispose.",
    "retain": "Retain permanently; no disposition is scheduled."
  },
  "entries": [
    {
      "code": "RIM-01",
      "function": "Records & Information Management",
      "series": "Records disposition review file",
      "scope": "Appraisal decisions, destruction authorisations, transfer manifests and the evidence behind them.",
      "retention": {
        "period": "permanent",
        "trigger": "closure"
      },
      "disposition": "transfer",
      "sensitivity": "internal",
      "keywords": [
        "disposition",
        "destruction",
        "appraisal",
        "disposal",
        "transfer to archive",
        "retention review"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · RIM-01"
        },
        {
          "ref": "ISO 15489-1:2016 (records management — concepts and principles)"
        }
      ]
    },
    {
      "code": "RIM-02",
      "function": "Records & Information Management",
      "series": "Access request (freedom of information) case file",
      "scope": "Requests for access to records, search and review notes, decision letters and appeal records.",
      "retention": {
        "period": "5 years",
        "trigger": "closure"
      },
      "disposition": "destroy",
      "sensitivity": "restricted",
      "keywords": [
        "foi",
        "freedom of information",
        "access request",
        "right to information",
        "disclosure decision",
        "redaction"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · RIM-02"
        }
      ]
    },
    {
      "code": "RIM-03",
      "function": "Records & Information Management",
      "series": "Records system change log",
      "scope": "Configuration changes, metadata schema revisions and migration logs for the records system.",
      "retention": {
        "period": "3 years",
        "trigger": "creation"
      },
      "disposition": "destroy",
      "sensitivity": "internal",
      "keywords": [
        "change log",
        "metadata schema",
        "migration log",
        "system configuration"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · RIM-03"
        }
      ]
    },
    {
      "code": "FIN-01",
      "function": "Finance & Procurement",
      "series": "Procurement contract file",
      "scope": "Tender documentation, evaluation reports, executed contracts, variations and contract closure.",
      "retention": {
        "period": "10 years",
        "trigger": "expiry"
      },
      "disposition": "transfer",
      "sensitivity": "internal",
      "keywords": [
        "contract",
        "procurement",
        "tender",
        "rfp",
        "vendor",
        "supplier",
        "variation",
        "statement of work"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · FIN-01"
        },
        {
          "ref": "ISO 15489-1:2016"
        }
      ]
    },
    {
      "code": "FIN-02",
      "function": "Finance & Procurement",
      "series": "Purchase order and invoice record",
      "scope": "Purchase orders, invoices, goods receipt and payment reconciliation for routine purchasing.",
      "retention": {
        "period": "7 years",
        "trigger": "closure"
      },
      "disposition": "destroy",
      "sensitivity": "internal",
      "keywords": [
        "invoice",
        "purchase order",
        "payment",
        "reconciliation",
        "accounts payable"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · FIN-02"
        }
      ]
    },
    {
      "code": "FIN-03",
      "function": "Finance & Procurement",
      "series": "Grant payment and acquittal record",
      "scope": "Payment schedules, acquittal statements and financial reporting for funded agreements.",
      "retention": {
        "period": "10 years",
        "trigger": "closure"
      },
      "disposition": "transfer",
      "sensitivity": "internal",
      "keywords": [
        "acquittal",
        "grant payment",
        "funding agreement",
        "financial report",
        "milestone payment"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · FIN-03"
        }
      ]
    },
    {
      "code": "GRV-01",
      "function": "Grants & Funding",
      "series": "Grant application assessment file",
      "scope": "Applications, eligibility checks, scoring sheets, panel notes and award decisions for competitive grants.",
      "retention": {
        "period": "7 years",
        "trigger": "closure"
      },
      "disposition": "transfer",
      "sensitivity": "internal",
      "keywords": [
        "grant",
        "application",
        "scoring",
        "assessment panel",
        "award decision",
        "eligibility",
        "funding round"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · GRV-01"
        }
      ]
    },
    {
      "code": "GRV-02",
      "function": "Grants & Funding",
      "series": "Grant acquittal report",
      "scope": "Recipient progress and acquittal reports, supporting evidence and acceptance decisions.",
      "retention": {
        "period": "7 years",
        "trigger": "closure"
      },
      "disposition": "transfer",
      "sensitivity": "internal",
      "keywords": [
        "acquittal report",
        "grant report",
        "milestone",
        "recipient",
        "progress report"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · GRV-02"
        }
      ]
    },
    {
      "code": "HRM-01",
      "function": "People & HR",
      "series": "Personnel file",
      "scope": "Appointment, conditions, performance, conduct and separation records for an employee.",
      "retention": {
        "period": "50 years",
        "trigger": "separation"
      },
      "disposition": "transfer",
      "sensitivity": "restricted",
      "keywords": [
        "employee",
        "personnel",
        "appointment",
        "performance review",
        "separation",
        "payroll record",
        "onboarding"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · HRM-01"
        },
        {
          "ref": "ISO 15489-1:2016"
        }
      ]
    },
    {
      "code": "HRM-02",
      "function": "People & HR",
      "series": "Recruitment campaign file",
      "scope": "Vacancy, applications, shortlisting and selection records for a recruitment round.",
      "retention": {
        "period": "2 years",
        "trigger": "closure"
      },
      "disposition": "destroy",
      "sensitivity": "restricted",
      "keywords": [
        "recruitment",
        "vacancy",
        "shortlist",
        "interview",
        "candidate",
        "selection panel"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · HRM-02"
        }
      ]
    },
    {
      "code": "HRM-03",
      "function": "People & HR",
      "series": "Workplace grievance case file",
      "scope": "Complaints, investigation notes, findings and outcomes for workplace grievances.",
      "retention": {
        "period": "7 years",
        "trigger": "closure"
      },
      "disposition": "destroy",
      "sensitivity": "restricted",
      "keywords": [
        "grievance",
        "misconduct",
        "investigation",
        "workplace complaint",
        "disciplinary"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · HRM-03"
        }
      ]
    },
    {
      "code": "HRM-04",
      "function": "People & HR",
      "series": "Training attendance record",
      "scope": "Course attendance, completion and assessment records for staff training.",
      "retention": {
        "period": "3 years",
        "trigger": "creation"
      },
      "disposition": "destroy",
      "sensitivity": "internal",
      "keywords": [
        "training",
        "course attendance",
        "completion certificate",
        "learning record"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · HRM-04"
        }
      ]
    },
    {
      "code": "CSV-01",
      "function": "Citizen & Customer Service",
      "series": "Complaint and case file",
      "scope": "Complaints, enquiries and service cases raised by a member of the public, and the response.",
      "retention": {
        "period": "5 years",
        "trigger": "closure"
      },
      "disposition": "destroy",
      "sensitivity": "restricted",
      "keywords": [
        "complaint",
        "customer",
        "enquiry",
        "case file",
        "service request",
        "public enquiry",
        "feedback"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · CSV-01"
        }
      ]
    },
    {
      "code": "CSV-02",
      "function": "Citizen & Customer Service",
      "series": "Service request triage log",
      "scope": "Intake, routing and first-response log for routine service requests.",
      "retention": {
        "period": "2 years",
        "trigger": "creation"
      },
      "disposition": "destroy",
      "sensitivity": "internal",
      "keywords": [
        "triage",
        "routing",
        "intake",
        "helpdesk",
        "service desk"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · CSV-02"
        }
      ]
    },
    {
      "code": "CSV-03",
      "function": "Citizen & Customer Service",
      "series": "Eligibility and entitlement decision record",
      "scope": "Assessments and decisions granting, varying or refusing an entitlement to a person or entity.",
      "retention": {
        "period": "10 years",
        "trigger": "closure"
      },
      "disposition": "transfer",
      "sensitivity": "restricted",
      "keywords": [
        "eligibility",
        "entitlement",
        "benefit decision",
        "assessment outcome",
        "determination"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · CSV-03"
        }
      ]
    },
    {
      "code": "SEC-01",
      "function": "Security & IT Operations",
      "series": "Security incident report",
      "scope": "Detection, containment, impact assessment and remediation records for a security incident.",
      "retention": {
        "period": "7 years",
        "trigger": "closure"
      },
      "disposition": "transfer",
      "sensitivity": "restricted",
      "keywords": [
        "security incident",
        "breach",
        "vulnerability",
        "cve",
        "penetration test",
        "containment",
        "cyber"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · SEC-01"
        },
        {
          "ref": "ISO 15489-1:2016"
        }
      ]
    },
    {
      "code": "SEC-02",
      "function": "Security & IT Operations",
      "series": "Access privilege change log",
      "scope": "Grants, changes and revocations of system access and privileged roles.",
      "retention": {
        "period": "3 years",
        "trigger": "creation"
      },
      "disposition": "destroy",
      "sensitivity": "restricted",
      "keywords": [
        "access",
        "privilege",
        "permission",
        "role assignment",
        "iam",
        "credentials"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · SEC-02"
        }
      ]
    },
    {
      "code": "ITP-01",
      "function": "Security & IT Operations",
      "series": "System outage post-incident review",
      "scope": "Incident timeline, root cause analysis, corrective actions and follow-up for a service outage.",
      "retention": {
        "period": "5 years",
        "trigger": "closure"
      },
      "disposition": "destroy",
      "sensitivity": "internal",
      "keywords": [
        "outage",
        "post-incident",
        "root cause",
        "availability",
        "service disruption",
        "rca"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · ITP-01"
        }
      ]
    },
    {
      "code": "LEG-01",
      "function": "Legal & Governance",
      "series": "Litigation and legal advice file",
      "scope": "Advice, pleadings, settlement negotiation and outcomes for litigation or legal risk matters.",
      "retention": {
        "period": "15 years",
        "trigger": "finalisation"
      },
      "disposition": "transfer",
      "sensitivity": "restricted",
      "keywords": [
        "litigation",
        "legal advice",
        "lawsuit",
        "settlement",
        "counsel",
        "subpoena",
        "legal hold"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · LEG-01"
        },
        {
          "ref": "ISO 15489-1:2016"
        }
      ]
    },
    {
      "code": "LEG-02",
      "function": "Legal & Governance",
      "series": "Board and committee minutes and papers",
      "scope": "Agendas, papers, minutes and resolutions of governing bodies and their committees.",
      "retention": {
        "period": "permanent",
        "trigger": "closure"
      },
      "disposition": "transfer",
      "sensitivity": "internal",
      "keywords": [
        "board",
        "committee",
        "minutes",
        "resolution",
        "agenda",
        "governance",
        "steering group"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · LEG-02"
        },
        {
          "ref": "ISO 15489-1:2016"
        }
      ]
    },
    {
      "code": "LEG-03",
      "function": "Legal & Governance",
      "series": "Delegation instrument and policy instrument",
      "scope": "Signed delegations, policy approvals and instruments of authorisation.",
      "retention": {
        "period": "permanent",
        "trigger": "superseded"
      },
      "disposition": "transfer",
      "sensitivity": "internal",
      "keywords": [
        "delegation",
        "policy approval",
        "instrument",
        "authorisation",
        "deed"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · LEG-03"
        }
      ]
    },
    {
      "code": "PRJ-01",
      "function": "Projects & Delivery",
      "series": "Project business case and closure report",
      "scope": "Approved business case, benefits profile and final closure report for a project.",
      "retention": {
        "period": "10 years",
        "trigger": "closure"
      },
      "disposition": "transfer",
      "sensitivity": "internal",
      "keywords": [
        "business case",
        "project closure",
        "benefits realisation",
        "epic",
        "programme"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · PRJ-01"
        }
      ]
    },
    {
      "code": "PRJ-02",
      "function": "Projects & Delivery",
      "series": "Project working papers",
      "scope": "Working notes, drafts, sprint artefacts and correspondence that support a project.",
      "retention": {
        "period": "3 years",
        "trigger": "closure"
      },
      "disposition": "destroy",
      "sensitivity": "internal",
      "keywords": [
        "sprint",
        "backlog",
        "working paper",
        "draft",
        "task",
        "story",
        "scrum"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · PRJ-02"
        }
      ]
    },
    {
      "code": "PRJ-03",
      "function": "Projects & Delivery",
      "series": "Change request log",
      "scope": "Change requests, impact assessments and approvals for delivered systems or services.",
      "retention": {
        "period": "5 years",
        "trigger": "creation"
      },
      "disposition": "destroy",
      "sensitivity": "internal",
      "keywords": [
        "change request",
        "change management",
        "impact assessment",
        "release approval"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · PRJ-03"
        }
      ]
    },
    {
      "code": "COM-01",
      "function": "Communications & Media",
      "series": "Media release and public statement",
      "scope": "Approved media releases, public statements and the clearance trail behind them.",
      "retention": {
        "period": "10 years",
        "trigger": "creation"
      },
      "disposition": "transfer",
      "sensitivity": "public",
      "keywords": [
        "media release",
        "press",
        "public statement",
        "announcement",
        "communications"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · COM-01"
        }
      ]
    },
    {
      "code": "COM-02",
      "function": "Communications & Media",
      "series": "Social media moderation record",
      "scope": "Moderation decisions, removed posts and response logs for official channels.",
      "retention": {
        "period": "2 years",
        "trigger": "creation"
      },
      "disposition": "destroy",
      "sensitivity": "internal",
      "keywords": [
        "social media",
        "moderation",
        "post removal",
        "channel response"
      ],
      "basis": [
        {
          "ref": "DemoGov FRS v1.0 · COM-02"
        }
      ]
    }
  ]
};

export default schedule;
