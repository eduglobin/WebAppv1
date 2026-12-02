# -*- coding: utf-8 -*-
"""
Script to generate EduGlobin_Entire_Application_HLD.tex and compile it to PDF using pdflatex.
Covers Functional Requirements, Non-Functional Requirements, System Architecture,
Data Catalog, State Machines, Concurrency Control, WebSockets, and Deployment.
"""

import os
import subprocess
import sys

def get_tex_content():
    return r'''\documentclass[11pt,a4paper,titlepage]{article}

\usepackage[utf8]{inputenc}
\usepackage[margin=0.75in]{geometry}
\usepackage{amsmath,amssymb}
\usepackage{booktabs}
\usepackage{tabularx}
\usepackage{longtable}
\usepackage{fancyhdr}
\usepackage{enumitem}
\usepackage{listings}
\usepackage{xcolor}
\usepackage{titlesec}
\usepackage{float}
\usepackage{hyperref}

\definecolor{primaryblue}{RGB}{24, 76, 120}
\definecolor{accentteal}{RGB}{18, 140, 126}
\definecolor{darkcharcoal}{RGB}{40, 44, 52}
\definecolor{lightgraybg}{RGB}{245, 247, 250}
\definecolor{bordergray}{RGB}{220, 224, 230}
\definecolor{codebg}{RGB}{240, 242, 245}
\definecolor{alertred}{RGB}{180, 40, 40}

\hypersetup{
    colorlinks=true,
    linkcolor=primaryblue,
    citecolor=accentteal,
    urlcolor=primaryblue,
    pdftitle={EduGlobin Entire Application High-Level Design (HLD)},
    pdfauthor={EduGlobin Core Engineering Team}
}

\pagestyle{fancy}
\fancyhf{}
\lhead{\textcolor{primaryblue}{\textbf{EduGlobin Platform}} — High-Level Design (HLD)}
\rhead{\textcolor{darkcharcoal}{Enterprise Architecture v3.0}}
\cfoot{\thepage}
\renewcommand{\headrulewidth}{0.6pt}
\renewcommand{\footrulewidth}{0.4pt}

\titleformat{\section}{\Large\bfseries\color{primaryblue}}{\thesection}{1em}{}[\titlerule]
\titleformat{\subsection}{\large\bfseries\color{accentteal}}{\thesubsection}{1em}{}
\titleformat{\subsubsection}{\normalsize\bfseries\color{darkcharcoal}}{\thesubsubsection}{1em}{}

\lstset{
    backgroundcolor=\color{codebg},
    basicstyle=\footnotesize\ttfamily,
    breaklines=true,
    frame=single,
    rulecolor=\color{bordergray},
    keywordstyle=\color{primaryblue}\bfseries,
    stringstyle=\color{accentteal},
    commentstyle=\color{gray}\itshape,
    showstringspaces=false
}

\begin{document}

% ─────────────────────────────────────────────────────────────────────────────
% TITLE PAGE
% ─────────────────────────────────────────────────────────────────────────────
\begin{titlepage}
    \centering
    \vspace*{1.5cm}
    
    {\Huge \bfseries \color{primaryblue} EduGlobin Platform}\\[0.4cm]
    {\LARGE \bfseries \color{darkcharcoal} Comprehensive System Architecture \& High-Level Design (HLD)}\\[0.6cm]
    {\large \itshape Multi-Tenant Study Space ERP, Real-Time Seat Allocation Engine, Physical Circulation Management \& Purpose-Driven Visitor Ecosystem}\\[1.5cm]
    
    \rule{\textwidth}{1.2pt}\\[1.0cm]
    
    \begin{tabular}{ll}
        \textbf{Document Version:} & 3.0 (Comprehensive Enterprise Edition) \\
        \textbf{System Classification:} & Full-Stack Cloud ERP \& Real-Time Distributed Engine \\
        \textbf{Scope of Specification:} & Entire Application (Student, Owner, Admin, Private, Govt, Institute) \\
        \textbf{Backend Technology Stack:} & Java 21, Spring Boot 3.4, PostgreSQL 15 + PostGIS, Redis 7, STOMP \\
        \textbf{Frontend Technology Stack:} & React 19, TypeScript, Vite, Tailwind CSS, SockJS WebSockets \\
        \textbf{Authentication \& Edge:} & Supabase Auth (JWT HS256 / JWKS), Caddy Edge Reverse Proxy \\
        \textbf{Date of Publication:} & October 2026 \\
        \textbf{Architecture Authority:} & EduGlobin Core Platform Engineering \& Systems Design Group \\
    \end{tabular}\\[1.5cm]
    
    \rule{\textwidth}{1.2pt}
    
    \vfill
    {\footnotesize \copyright\ 2026 EduGlobin Platform Inc. All rights reserved. Strictly Confidential \& Proprietary Document.}
\end{titlepage}

\tableofcontents
\newpage

% ─────────────────────────────────────────────────────────────────────────────
% SECTION 1: EXECUTIVE SUMMARY & SYSTEM OVERVIEW
% ─────────────────────────────────────────────────────────────────────────────
\section{Executive Summary \& System Overview}

\subsection{Mission and Strategic Purpose}
EduGlobin is a high-concurrency, multi-tenant Study Space, Digital Library, and Physical Circulation ERP Platform. It addresses a deep systemic operational failure in study infrastructure across emerging markets:
\begin{enumerate}[leftmargin=*]
    \item \textbf{Seat Hoarding \& Ghost Occupancy:} In traditional public and college libraries, students claim desks by leaving personal items (books, bags) and remain physically absent for hours, denying access to peers.
    \item \textbf{Double-Booking \& Allocation Race Conditions:} High-demand study halls face massive booking collisions during morning shift openings and exam seasons.
    \item \textbf{Rigid vs Flexible Operating Paradigms:} Private commercial libraries operate on fixed shifts or monthly rentals, whereas academic university libraries require dynamic, flexible continuous slots (30 to 240 minutes) with sanitization buffers.
    \item \textbf{Fragmented Circulation \& Visitor Access:} University and municipal libraries maintain disjointed physical book circulation logs and lack automated time-window tracking for visitors entering purely to borrow or attend short meetings.
\end{enumerate}

EduGlobin solves these challenges by unifying \textbf{Private Commercial Study Halls}, \textbf{Government Municipal Libraries}, and \textbf{Academic Institution Libraries} into a single, cohesive distributed platform.

\subsection{Core System Personas}
The system serves four primary authenticated user personas:
\begin{itemize}[leftmargin=*]
    \item \textbf{Student / Aspirant:} Discovers libraries via LGD geospatial search, views 2D live interactive floor matrices, executes atomic 7-minute seat holds, checks in via cryptographic QR passes, initiates Temporary Out requests, and shortens sessions via ``Reduce Time''.
    \item \textbf{Library Owner / Private Partner:} Manages commercial shifts, configures tiered locker pricing, executes counter walk-in POS bookings with dynamic UPI QR generation, monitors live floor status, and audits monthly subscription revenues.
    \item \textbf{Academic Campus Librarian:} Configures flexible slot limits (30--240 min) and student daily usage ceilings, operates the fast-track book circulation desk, grants 30-minute book-issue visitor passes, and performs 1-click force-removals for excessive absences.
    \item \textbf{Super Administrator:} Manages national Local Government Directory (LGD) location hierarchies, approves onboarding applications, governs price changes and coin commissions, reviews escalation tickets, and oversees system telemetry.
\end{itemize}

% ─────────────────────────────────────────────────────────────────────────────
% SECTION 2: VERTICAL ARCHITECTURE MATRIX
% ─────────────────────────────────────────────────────────────────────────────
\section{Domain Architecture: The Three Library Verticals}

EduGlobin implements vertical-specific domain rules within a unified multi-tenant schema via the \texttt{library\_category} discriminator:

\begin{longtable}{p{0.18\textwidth} p{0.25\textwidth} p{0.25\textwidth} p{0.25\textwidth}}
\toprule
\textbf{Architectural Dimension} & \textbf{Private Commercial} (\texttt{PRIVATE}) & \textbf{Government Public} (\texttt{GOVERNMENT}) & \textbf{Academic Institution} (\texttt{INSTITUTE}) \\
\midrule
\endfirsthead
\toprule
\textbf{Architectural Dimension} & \textbf{Private Commercial} (\texttt{PRIVATE}) & \textbf{Government Public} (\texttt{GOVERNMENT}) & \textbf{Academic Institution} (\texttt{INSTITUTE}) \\
\midrule
\endhead
\bottomrule
\endfoot

\textbf{Booking Paradigm} & Fixed time shifts (Morning, Afternoon, Evening, Night) + Monthly & Fixed shifts or free daily walk-in entry & Dynamic flexible slots (30--240 min) with turnover buffers \\
\addlinespace
\textbf{Commercial Model} & Paid transactions (Razorpay, UPI QR, Coins, Offline Cash) & Free zero-cost passes or nominal govt tokens & Gated access via institutional tuition / campus enrollment \\
\addlinespace
\textbf{Identity \& Gating} & Mobile OTP, Govt ID KYC (Aadhaar, Voter ID, PAN) & Government Identity Document validation & Institutional email domain gating + College ID Regex verification \\
\addlinespace
\textbf{Seat Allocation Rule} & Multiple seats allowed per user account & Single active pass per citizen & \textbf{Single Active Seat Rule} (Strictly 1 seat campus-wide) \\
\addlinespace
\textbf{High-Demand Overflow} & Waitlist call notifications or alternative libraries & First-come, first-served physical queue & Automated \textbf{FIFO Seat Queue} with 2-minute time-boxed claim windows \\
\addlinespace
\textbf{Daily Utilization Cap} & Unlimited (capped only by purchased shift duration) & Standard operating hours & \texttt{max\_daily\_minutes\_per\_student} (e.g., 360 min/day) \\
\addlinespace
\textbf{Temporary Out Tracking} & Optional manual desk tracking & Manual visitor register log & Digital \textbf{Temporary Out with Reason} + 30m warning + 45m auto-vacate \\
\addlinespace
\textbf{Circulation \& Visitors} & No physical book lending desk & Manual public catalog log & Integrated \textbf{30-Min Book Issue Pass} + \texttt{item\_log\_entries} \\
\addlinespace
\textbf{Session Shortening} & No refund for early physical departure & Student departs without checkout & \textbf{Reduce Time Tool}: releases desk early, re-credits daily quota \\
\bottomrule
\end{longtable}

% ─────────────────────────────────────────────────────────────────────────────
% SECTION 3: FUNCTIONAL REQUIREMENTS SPECIFICATION (FRS)
% ─────────────────────────────────────────────────────────────────────────────
\section{Functional Requirements Specification (FRS)}

\subsection{FR-01: Authentication, Identity \& Role-Based Access Control (RBAC)}
\begin{itemize}[leftmargin=*]
    \item \textbf{FR-01.1 Token Verification:} The backend shall operate as a stateless OAuth2 Resource Server validating HMAC-SHA256 JWT tokens issued by Supabase Auth with JWKS public key rotation.
    \item \textbf{FR-01.2 Role Hierarchy:} The system shall enforce four distinct security roles: \texttt{ROLE\_STUDENT}, \texttt{ROLE\_OWNER}, \texttt{ROLE\_LIBRARIAN}, and \texttt{ROLE\_SUPER\_ADMIN}.
    \item \textbf{FR-01.3 Institutional Domain Gating:} For academic libraries (\texttt{INSTITUTE}), login and booking checkout shall strictly enforce that \texttt{profile.email} matches \texttt{libraries.allowed\_email\_domain} (e.g., \texttt{@bits-pilani.ac.in}).
    \item \textbf{FR-01.4 IRCTC-Style Identity Cache:} Student profile details (\texttt{college\_id\_number}, \texttt{branch}, \texttt{year}, \texttt{gender}) shall be cached in \texttt{student\_library\_profiles} to enable 1-click checkout without re-entry.
\end{itemize}

\subsection{FR-02: Geospatial Discovery \& Local Government Directory (LGD)}
\begin{itemize}[leftmargin=*]
    \item \textbf{FR-02.1 Administrative Hierarchy:} Location data shall strictly adhere to the Indian Local Government Directory (LGD) structure: State $\rightarrow$ District $\rightarrow$ Sub-District / Tehsil $\rightarrow$ Village / Block.
    \item \textbf{FR-02.2 Spatial Radius Search:} The system shall execute PostGIS spatial indexing queries utilizing \texttt{ST\_DWithin} and \texttt{ST\_DistanceSphere} to return libraries within a user-defined physical radius ($1\text{ km}$ to $50\text{ km}$).
    \item \textbf{FR-02.3 On-Demand Lazy Geocoding:} When a user searches for an unindexed village, \texttt{OnDemandVillageGeocodeService} shall dynamically resolve precise coordinates via geocoding APIs and persist coordinates to prevent duplicate external lookups.
    \item \textbf{FR-02.4 Multi-Factor Scoring Algorithm:} Search results shall be ranked using a deterministic weighted scoring formula evaluating distance proximity, price affordability, seat availability, and amenities (AC, Wi-Fi, Power sockets).
\end{itemize}

\subsection{FR-03: Real-Time Seat Matrix, Layout Blueprint \& Amenities}
\begin{itemize}[leftmargin=*]
    \item \textbf{FR-03.1 2D Interactive Grid:} The frontend shall render a visual 2D matrix ($N \times M$) representing physical library floor plans with row and column indexes.
    \item \textbf{FR-03.2 Live Status Indicators:} Every desk must visibly reflect one of six atomic states: \texttt{AVAILABLE} (Green), \texttt{LOCKED} (Yellow 7-min hold), \texttt{BOOKED} (Blue/Violet awaiting arrival), \texttt{IN\_USE} (Red active session), \texttt{TEMPORARY\_OUT} (Amber stepped out), or \texttt{MAINTENANCE} (Gray disabled).
    \item \textbf{FR-03.3 Specialized Desk Tags:} Desks shall support feature flags: \texttt{has\_power\_socket}, \texttt{is\_ac\_zone}, \texttt{is\_girls\_only}, and \texttt{is\_sofa\_lounge}.
    \item \textbf{FR-03.4 Girls-Only Zone Enforcement:} Desks marked \texttt{is\_girls\_only = true} shall reject locking or booking requests if \texttt{student\_library\_profiles.gender != 'FEMALE'}.
\end{itemize}

\subsection{FR-04: Dual Booking Engine \& Concurrency Control}
\begin{itemize}[leftmargin=*]
    \item \textbf{FR-04.1 Fixed Shift Booking:} For commercial/govt libraries, students reserve predefined shifts (Morning 08:00--14:00, Evening 14:00--20:00, Full Day). Pre-booking shall enforce a 30-minute advance booking window.
    \item \textbf{FR-04.2 Custom Flexible Slot Booking:} For academic libraries, students select continuous intervals (30 to 240 minutes). The \texttt{FlexibleSlotAvailabilityService} shall validate interval collision and append a 5-minute sanitization/turnover buffer.
    \item \textbf{FR-04.3 7-Minute Atomic Seat Freeze:} When a student initiates reservation, an atomic Redis lock key (\texttt{LOCK:SEAT:\{seatId\}}) shall be acquired with a 420-second TTL. The desk transitions to \texttt{LOCKED}. If confirmed within 7 minutes, it transitions to \texttt{BOOKED}; otherwise, the lock auto-evicts and reverts the desk to \texttt{AVAILABLE}.
\end{itemize}

\subsection{FR-05: Fair Allocation Engine \& Waitlist Management}
\begin{itemize}[leftmargin=*]
    \item \textbf{FR-05.1 Single Active Seat Rule:} A student shall be strictly prohibited from holding more than one concurrent active reservation across the entire institution.
    \item \textbf{FR-05.2 Daily Quota Ceiling:} Total booked duration per student across all sessions in a single calendar day shall not exceed \texttt{libraries.max\_daily\_minutes\_per\_student} (default: 360 minutes).
    \item \textbf{FR-05.3 FIFO Seat Queue:} When a library is 100\% occupied, students can join a FIFO waitlist (\texttt{seat\_queue\_entries}). When any seat is vacated, the engine offers it to the highest-ranking candidate with a 2-minute time-boxed claim window.
    \item \textbf{FR-05.4 Queue-Gated Top-Ups:} If an active student requests a session extension (top-up) but the waitlist queue length is $>0$, the top-up request is blocked to ensure fair turnover.
\end{itemize}

\subsection{FR-06: Gate Check-In, Verification \& Self-Vacate}
\begin{itemize}[leftmargin=*]
    \item \textbf{FR-06.1 Cryptographic QR Code:} The student app displays an HMAC-SHA256 signed QR code containing \texttt{bookingId}, \texttt{seatNumber}, and an encrypted timestamp payload refreshed every 60 seconds.
    \item \textbf{FR-06.2 Passcode Fallback:} For offline or camera failure scenarios, an 8-character alphanumeric passcode can be manually entered on the librarian/owner scanner console.
    \item \textbf{FR-06.3 Check-In Transition:} Successful gate scan transitions the booking from \texttt{BOOKED} to \texttt{IN\_USE} and initializes \texttt{checked\_in\_at = NOW()}.
    \item \textbf{FR-06.4 Unilateral Self-Vacate:} The student portal provides a 1-click ``Vacate Seat'' button that immediately updates status to \texttt{COMPLETED}, clears the desk to \texttt{AVAILABLE}, and triggers queue promotion.
\end{itemize}

\subsection{FR-07: Real-Time Session Monitoring \& Away Management}
\begin{itemize}[leftmargin=*]
    \item \textbf{FR-07.1 Active Stopwatch:} The student dashboard and librarian console display an active stopwatch computing real-time study duration:
    $$\text{time\_spent\_minutes} = \frac{\text{EXTRACT(EPOCH FROM (NOW()} - \text{checked\_in\_at}))}{60}$$
    \item \textbf{FR-07.2 Temporary Out with Reason:} When stepping out, the student selects a categorized reason: \texttt{WASHROOM}, \texttt{LUNCH\_BREAK}, \texttt{PHONE\_CALL}, \texttt{URGENT\_WORK}, or \texttt{FACULTY\_MEETING}. The desk transitions to \texttt{TEMPORARY\_OUT}.
    \item \textbf{FR-07.3 30-Minute Away Warning:} If a student remains away for $>30$ minutes, an automated high-priority push notification and SMS alert are dispatched.
    \item \textbf{FR-07.4 45-Minute Auto-Vacation:} If away duration exceeds 45 minutes, the system marks the booking \texttt{FORCE\_VACATED\_EXCESSIVE\_AWAY}, clears the desk to \texttt{AVAILABLE}, and alerts staff to pack personal belongings.
\end{itemize}

\subsection{FR-08: Student Early Release: ``Wants to Reduce Time''}
\begin{itemize}[leftmargin=*]
    \item \textbf{FR-08.1 Early Release Tool:} Students finishing study early can shorten their booking via \texttt{PATCH /reduce-time}.
    \item \textbf{FR-08.2 Quota Re-Crediting:} The system adjusts \texttt{end\_time = NOW()} and refunds the unconsumed minutes back to the student's daily quota allowance.
    \item \textbf{FR-08.3 Immediate Queue Dispatch:} The freed desk is immediately offered to the top waiting student in the FIFO queue.
\end{itemize}

\subsection{FR-09: Counter POS Desk Operations \& Walk-In Booking}
\begin{itemize}[leftmargin=*]
    \item \textbf{FR-09.1 Walk-In Entry:} Desk staff can assign vacant seats to walk-in students without prior app bookings.
    \item \textbf{FR-09.2 Dual Payment Handling:} Supports direct Cash collection (instant \texttt{IN\_USE}) or Dynamic UPI QR generation (auto-transitions to \texttt{IN\_USE} upon webhook confirmation).
    \item \textbf{FR-09.3 1-Click Force Removal:} Librarians can instantly clear desks occupied by ghost belongings or absent students with mandatory reason logging.
\end{itemize}

\subsection{FR-10: Physical Book Circulation Desk}
\begin{itemize}[leftmargin=*]
    \item \textbf{FR-10.1 Lightweight Item Logging:} Academic libraries record book borrowing in \texttt{item\_log\_entries} with \texttt{student\_library\_profile\_id}, \texttt{item\_name}, \texttt{action} (\texttt{ISSUED} or \texttt{RETURNED}), and staff ID.
    \item \textbf{FR-10.2 Overdue Sweeper:} Automated daily cron identifies unreturned books beyond the maximum loan period and flags student profiles with borrowing blocks.
\end{itemize}

\subsection{FR-11: Purpose-Driven Visitor Access Suite}
\begin{itemize}[leftmargin=*]
    \item \textbf{FR-11.1 30-Minute Book Issue Pass:} Fast-track entry pass for non-desk users visiting exclusively to borrow/return books.
    \item \textbf{FR-11.2 Overtime Alert Sirens:} If a visitor holding a 30-minute Book Issue pass remains inside beyond 30 minutes, an automated alert flashes on the security entrance kiosk.
    \item \textbf{FR-11.3 Meeting \& Study Passes:} Specialized temporary passes for campus collaboration rooms and visiting external researchers.
\end{itemize}

\subsection{FR-12: Locker Management Ecosystem}
\begin{itemize}[leftmargin=*]
    \item \textbf{FR-12.1 Operational Modes:} Libraries configure lockers as \texttt{NO\_LOCKERS}, \texttt{FREE\_LOCKERS}, or \texttt{PAID\_MANAGED}.
    \item \textbf{FR-12.2 Tiered Pricing:} Supports hourly, daily, weekly, and monthly rates linked to seat bookings or sold independently.
    \item \textbf{FR-12.3 Key Return \& Vacate Verification:} Dual confirmation by student and staff upon locker vacation.
\end{itemize}

\subsection{FR-13: Financials, Pricing Governance \& Tiered Refunds}
\begin{itemize}[leftmargin=*]
    \item \textbf{FR-13.1 Tiered Cancellation Matrix:} Graduated refund schedule based on time remaining before shift start ($>24\text{h} \rightarrow 90\%$, $2\text{--}24\text{h} \rightarrow 50\%$, $<2\text{h} \rightarrow 0\%$).
    \item \textbf{FR-13.2 Price-Change Governance:} Partner price increases require 7-day advance notice and admin approval if exceeding platform threshold percentages.
    \item \textbf{FR-13.3 Platform Coin Ledger:} Double-entry ledger tracking promotional coins, commission debits, and student wallet balances.
\end{itemize}

\subsection{FR-14: Complaints, Community \& Platform Governance}
\begin{itemize}[leftmargin=*]
    \item \textbf{FR-14.1 Categorized Complaints:} Students submit tickets regarding noise, Wi-Fi failure, cleanliness, or AC malfunction.
    \item \textbf{FR-14.2 Anonymous Reporting:} Option to file sensitive peer complaints anonymously.
    \item \textbf{FR-14.3 Immutable Audit Logs:} Every administrative action, booking override, and force vacate is logged with actor UUID and timestamp.
\end{itemize}

% ─────────────────────────────────────────────────────────────────────────────
% SECTION 4: NON-FUNCTIONAL REQUIREMENTS SPECIFICATION (NFRS)
% ─────────────────────────────────────────────────────────────────────────────
\section{Non-Functional Requirements Specification (NFRS)}

\subsection{NFR-01: Performance \& Latency Budgets}
\begin{longtable}{p{0.35\textwidth} p{0.25\textwidth} p{0.35\textwidth}}
\toprule
\textbf{Transaction / Operation} & \textbf{Latency Target (p95)} & \textbf{Architectural Mechanism} \\
\midrule
\endfirsthead
\toprule
\textbf{Transaction / Operation} & \textbf{Latency Target (p95)} & \textbf{Architectural Mechanism} \\
\midrule
\endhead
\bottomrule
\endfoot

\textbf{Redis Atomic Seat Hold} & $< 15\text{ ms}$ & Single-roundtrip Redis \texttt{SETNX} with pipeline \\
\addlinespace
\textbf{WebSocket Delta Propagation} & $< 250\text{ ms}$ end-to-end & STOMP over lightweight binary TCP broker \\
\addlinespace
\textbf{Seat Matrix Grid Query} & $< 50\text{ ms}$ & Composite B-Tree index on \texttt{(library\_id, row\_idx, col\_idx)} \\
\addlinespace
\textbf{LGD Spatial Radius Search} & $< 20\text{ ms}$ & PostGIS GIST index on \texttt{libraries.coordinates} \\
\addlinespace
\textbf{Gate QR Scanner Verification} & $< 100\text{ ms}$ & In-memory HMAC validation before DB update \\
\bottomrule
\end{longtable}

\subsection{NFR-02: Scalability \& Concurrency}
\begin{itemize}[leftmargin=*]
    \item \textbf{System Capacity:} Designed to sustain 100,000+ active students, 5,000+ partner libraries, and 50,000 concurrent active sessions.
    \item \textbf{Flash-Crowd Contention:} Capable of handling 500 requests/second targeting a single released desk during peak exam morning rush. Redis serialization guarantees strictly one lock winner and 499 deterministic 409 Conflict rejections.
    \item \textbf{Connection Scaling:} Spring Boot 3.4 with Java 21 Virtual Threads (Project Loom) handling 10,000+ concurrent I/O servlet connections without thread starvation.
\end{itemize}

\subsection{NFR-03: High Availability \& Fault Tolerance}
\begin{itemize}[leftmargin=*]
    \item \textbf{Uptime SLA:} 99.95\% platform availability ($< 4.38$ hours unscheduled downtime per year).
    \item \textbf{Graceful Degradation:} If Redis becomes unavailable, the booking engine automatically falls back to PostgreSQL pessimistic row-level locking (\texttt{SELECT ... FOR UPDATE NOWAIT}).
    \item \textbf{Self-Healing Schedulers:} Distributed background cron sweepers continuously detect and auto-remedy orphaned locks, lagging seat states, and zombie sessions.
\end{itemize}

\subsection{NFR-04: Security, Identity \& Privacy}
\begin{itemize}[leftmargin=*]
    \item \textbf{Stateless JWT Verification:} All incoming requests are authenticated via Supabase JWTs validated against cached public keys.
    \item \textbf{Owner Data Masking:} To protect student privacy, public desk views and partner owner dashboards mask sensitive PII (e.g., student name displayed as \texttt{Karan S***}, phone as \texttt{+91-XXXXX-1234}).
    \item \textbf{Defense in Depth:} Caddy reverse proxy enforces TLS 1.3, strict rate limiting (100 req/min per IP on booking endpoints), and security headers (CSP, HSTS).
\end{itemize}

\subsection{NFR-05: Concurrency Control \& ACID Guarantees}
\begin{itemize}[leftmargin=*]
    \item \textbf{Transactional Integrity:} Multi-table checkout updates (booking creation, seat status mutation, wallet debit, queue advancement) are executed within strict Spring \texttt{@Transactional} boundaries.
    \item \textbf{Lock Token Ownership Check:} Lock release verifies token ownership using Lua scripts to prevent accidental eviction of a lock refreshed by another process.
    \item \textbf{Idempotent Webhooks:} Payment and QR check-in webhooks utilize unique idempotency keys to prevent duplicate billing or attendance double-counting.
\end{itemize}

% ─────────────────────────────────────────────────────────────────────────────
% SECTION 5: SYSTEM ARCHITECTURE & COMPONENT TOPOLOGY
% ─────────────────────────────────────────────────────────────────────────────
\section{System Architecture \& Component Topology}

\subsection{High-Level Multi-Tier Architectural Block Diagram}

\begin{figure}[H]
\centering
\begin{lstlisting}[basicstyle=\tiny\ttfamily]
+---------------------------------------------------------------------------------------------------+
|                                      CLIENT PRESENTATION TIER                                     |
|  +-----------------------------+  +-------------------------------+  +-------------------------+  |
|  |     Student Web / PWA       |  |     Owner / Partner Portal    |  |   Admin Super Console   |  |
|  | (React 19 + TypeScript+Vite)|  |  (React 19, Desk POS Scanner) |  |   (LGD, KYC, Audits)    |  |
|  +-----------------------------+  +-------------------------------+  +-------------------------+  |
+-------------------------------------------------+-------------------------------------------------+
                                                  | HTTPS / WSS (Port 443)
+-------------------------------------------------v-------------------------------------------------+
|                                    EDGE & REVERSE PROXY GATEWAY                                   |
|  +---------------------------------------------------------------------------------------------+  |
|  |   Caddy Edge Proxy: TLS 1.3 Termination | Rate Limiting | Gzip/Brotli | WebSocket Routing   |  |
|  +---------------------------------------------------------------------------------------------+  |
|  |   Supabase Auth Engine: JWT Issuance (HS256) | OAuth2 | Institutional Domain Claims          |  |
|  +---------------------------------------------------------------------------------------------+  |
+-------------------------------------------------+-------------------------------------------------+
                                                  | Authenticated REST & STOMP Messages
+-------------------------------------------------v-------------------------------------------------+
|                            SPRING BOOT 3.4 APPLICATION SERVER CLUSTER                             |
|  +-------------------------+  +---------------------------+  +---------------------------------+  |
|  |  Booking & Shift Engine |  |  7-Min Atomic Lock Manager|  |  Fair Allocation & Queue Engine |  |
|  +-------------------------+  +---------------------------+  +---------------------------------+  |
|  +-------------------------+  +---------------------------+  +---------------------------------+  |
|  | Real-Time Session Watch |  |  Circulation & Visitor Log|  |  STOMP WebSocket Delta Broker   |  |
|  +-------------------------+  +---------------------------+  +---------------------------------+  |
|  +---------------------------------------------------------------------------------------------+  |
|  | Schedulers: 7-Min Lock Sweeper | 30m Away Warning | 45m Auto-Vacate | 15m Session Ending   |  |
|  +---------------------------------------------------------------------------------------------+  |
+------------------------------------+-------------------------------------+------------------------+
                                     |                                     |
+------------------------------------v----+   +----------------------------v------------------------+
|        REDIS 7 IN-MEMORY CLUSTER        |   |           POSTGRESQL 15 + POSTGIS CLUSTER           |
| * LOCK:SEAT:{seatId} (420s TTL)         |   | * 40 Flyway Database Migrations (V1 to V40)          |
| * Session Stopwatches & Cache           |   | * PostGIS Spatial Engine: ST_DWithin / ST_Point     |
| * Ephemeral Queue Promotion Tokens      |   | * HikariCP Connection Pool (Min: 50, Max: 100)      |
+-----------------------------------------+   +-----------------------------------------------------+
\end{lstlisting}
\caption{EduGlobin End-to-End Enterprise Architecture Diagram}
\end{figure}

\subsection{Component Decomposition}
\begin{enumerate}[leftmargin=*]
    \item \textbf{Presentation Tier:} Built with React 19, TypeScript, and Vite. Utilizes HTML5 Canvas and SVG for responsive rendering of complex 200+ desk floor plans. STOMP over SockJS maintains persistent bi-directional channels for instant seat delta painting.
    \item \textbf{Edge Tier:} Caddy acts as the edge ingress, routing REST traffic to Spring Boot controllers and upgrading WebSocket handshakes to STOMP endpoints.
    \item \textbf{Application Tier:} Spring Boot 3.4 running on Java 21. Adopts domain-driven modular boundaries: \texttt{com.eduglobin.booking}, \texttt{com.eduglobin.partner}, \texttt{com.eduglobin.library.search}, \texttt{com.eduglobin.circulation}, and \texttt{com.eduglobin.reporting}.
    \item \textbf{Persistence Tier:} PostgreSQL 15 with PostGIS handles spatial queries, transaction ledgers, and operational relational tables. Redis 7 handles distributed concurrency locks and high-speed temporary counters.
\end{enumerate}

% ─────────────────────────────────────────────────────────────────────────────
% SECTION 6: COMPREHENSIVE DATA MODEL & SCHEMA CATALOG
% ─────────────────────────────────────────────────────────────────────────────
\section{Comprehensive Data Architecture \& Schema Catalog}

EduGlobin's relational schema is governed by 40 cumulative Flyway migrations (\texttt{V1} through \texttt{V40}). Below is the catalog of the core system entities:

\begin{longtable}{p{0.22\textwidth} p{0.38\textwidth} p{0.35\textwidth}}
\toprule
\textbf{Entity Name} & \textbf{Key Columns \& Data Types} & \textbf{Architectural Function} \\
\midrule
\endfirsthead
\toprule
\textbf{Entity Name} & \textbf{Key Columns \& Data Types} & \textbf{Architectural Function} \\
\midrule
\endhead
\bottomrule
\endfoot

\texttt{libraries} & \texttt{id UUID PK, name VARCHAR, library\_category VARCHAR, allowed\_email\_domain VARCHAR, institute\_id\_format\_regex VARCHAR, min\_booking\_minutes INT, max\_booking\_minutes INT, max\_daily\_minutes\_per\_student INT, turnover\_buffer\_minutes INT, locker\_mode VARCHAR, coordinates GEOMETRY(Point, 4326)} & Central multi-tenant library registry holding location, categorization, and operational rules. \\
\addlinespace
\texttt{seat\_desks} & \texttt{id UUID PK, library\_id UUID FK, desk\_number VARCHAR, row\_idx INT, col\_idx INT, has\_power\_socket BOOLEAN, is\_ac\_zone BOOLEAN, is\_girls\_only BOOLEAN, current\_status VARCHAR} & Physical desk units with coordinates, features, and real-time operational status. \\
\addlinespace
\texttt{student\_library\_profiles} & \texttt{id UUID PK, student\_id UUID FK, library\_id UUID FK, institute\_email VARCHAR, institute\_id\_number VARCHAR, branch VARCHAR, year VARCHAR, gender VARCHAR, is\_active BOOLEAN} & IRCTC-style cached institutional student identity per campus library. \\
\addlinespace
\texttt{bookings} & \texttt{id UUID PK, library\_id UUID FK, seat\_id UUID FK, student\_id UUID FK, booking\_type VARCHAR, start\_time TIMESTAMPTZ, end\_time TIMESTAMPTZ, status VARCHAR, checked\_in\_at TIMESTAMPTZ, is\_temporarily\_out BOOLEAN, stepped\_out\_at TIMESTAMPTZ, stepped\_out\_reason VARCHAR, reduced\_by\_minutes INT, vacate\_passcode VARCHAR} & Primary reservation record tracking lifecycle, attendance, away time, and early release. \\
\addlinespace
\texttt{seat\_queue\_entries} & \texttt{id UUID PK, library\_id UUID FK, student\_id UUID FK, seat\_preference VARCHAR, requested\_duration\_minutes INT, status VARCHAR, offered\_seat\_id UUID FK, offer\_expires\_at TIMESTAMPTZ} & FIFO waitlist queue with 2-minute time-boxed claim windows for peak occupancy. \\
\addlinespace
\texttt{visitor\_temp\_passes} & \texttt{id UUID PK, library\_id UUID FK, visitor\_name VARCHAR, visitor\_phone VARCHAR, purpose VARCHAR, window\_minutes INT, is\_checked\_in BOOLEAN, checked\_in\_at TIMESTAMPTZ, overtime\_notified\_at TIMESTAMPTZ} & Purpose-driven visitor passes (Book Issue 30-min window, Meeting, Study) without desks. \\
\addlinespace
\texttt{item\_log\_entries} & \texttt{id UUID PK, library\_id UUID FK, student\_library\_profile\_id UUID FK, item\_name VARCHAR, action VARCHAR, verified\_by\_id UUID FK, created\_at TIMESTAMPTZ} & Fast-track physical book circulation ledger (Issue / Return). \\
\addlinespace
\texttt{lockers} & \texttt{id UUID PK, library\_id UUID FK, locker\_number VARCHAR, status VARCHAR, price\_hourly NUMERIC, price\_daily NUMERIC, price\_weekly NUMERIC, price\_monthly NUMERIC} & Physical locker units with tiered pricing structures. \\
\addlinespace
\texttt{session\_topups} & \texttt{id UUID PK, booking\_id UUID FK, added\_minutes INT, amount\_paid NUMERIC, payment\_mode VARCHAR, new\_valid\_until TIMESTAMPTZ} & History of incremental session time extensions. \\
\addlinespace
\texttt{audit\_logs} & \texttt{id UUID PK, actor\_id UUID FK, action VARCHAR, entity\_type VARCHAR, entity\_id UUID, details JSONB, created\_at TIMESTAMPTZ} & Immutable tamper-evident operational and financial audit trail. \\
\bottomrule
\end{longtable}

% ─────────────────────────────────────────────────────────────────────────────
% SECTION 7: CORE STATE MACHINES & ALGORITHMIC WORKFLOWS
% ─────────────────────────────────────────────────────────────────────────────
\section{Core State Machines \& Algorithmic Workflows}

\subsection{State Machine: Seat Desk Operational Transitions}

\begin{figure}[H]
\centering
\begin{lstlisting}[basicstyle=\footnotesize\ttfamily]
               +-------------------------------------------------+
               |                                                 |
               v                                                 |
        [ AVAILABLE ] ----(Student holds desk: 7-min TTL)----> [ LOCKED ]
               ^                                                 |
               |-----(7-min timer expires unconfirmed)-----------+
               |                                                 |
               |                                     (Student confirms booking)
               |                                                 |
               |                                                 v
               +-----(15-min No-show timeout)---------------- [ BOOKED ]
               |                                                 |
               |                                        (Gate QR check-in)
               |                                                 |
               |                                                 v
               |                                              [ IN_USE ]
               |                                              |      ^
               |           (Steps out: declares reason)       |      | (Returns & scans)
               |           +----------------------------------+      |
               |           |                                         |
               |           v                                         |
               |    [ TEMPORARY_OUT ] -------------------------------+
               |           |
               |    (Away > 45 mins: auto-vacated)
               |           |
               |           v
               +--- [ FORCE_VACATED ]
               |
               +---(Student vacates early / Session completes)
\end{lstlisting}
\caption{Seat Desk State Transition Lifecycle}
\end{figure}

\subsection{Algorithm 1: 7-Minute Atomic Seat Freeze Protocol}
\begin{lstlisting}[language=Java]
public FreezeResult freezeSeat(UUID seatId, UUID studentId, int durationMinutes) {
    String lockKey = "LOCK:SEAT:" + seatId;
    String lockValue = studentId.toString() + ":" + System.currentTimeMillis();
    
    // Execute atomic SETNX with 420 seconds (7 minutes) TTL
    Boolean acquired = redisTemplate.opsForValue()
        .setIfAbsent(lockKey, lockValue, Duration.ofSeconds(420));
        
    if (Boolean.TRUE.equals(acquired)) {
        // Update database desk status
        seatDeskRepository.updateStatus(seatId, "LOCKED");
        // Broadcast WebSocket delta to all clients on /topic/library/{id}/seats
        seatBroadcaster.broadcastSeatChange(seatId, "LOCKED");
        return new FreezeResult(true, Instant.now().plusSeconds(420));
    }
    throw new SeatAlreadyLockedException("Seat is currently held by another student.");
}
\end{lstlisting}

\subsection{Algorithm 2: Continuous Flexible Slot Interval Overlap Detection}
Let a student request a flexible slot on desk $S$ for interval $[T_{\text{start}}, T_{\text{end}}]$. Let $\Delta_{\text{buf}}$ be the library's turnover buffer (default: 5 minutes). The system verifies that no conflicting active booking exists:

$$\text{Collision Query: } \text{COUNT}(*) = 0 \quad \text{WHERE } \text{seat\_id} = S$$
$$\text{AND status} \in \{\text{'CONFIRMED'}, \text{'CHECKED\_IN'}, \text{'TEMPORARY\_OUT'}\}$$
$$\text{AND } \max(\text{start\_time}, T_{\text{start}}) < \min(\text{end\_time} + \Delta_{\text{buf}}, T_{\text{end}} + \Delta_{\text{buf}})$$

If $\text{COUNT} > 0$, the request is rejected with HTTP 409 Conflict and alternative start times are computed.

\subsection{Algorithm 3: Automated FIFO Queue Promotion Workflow}
When any desk $S$ is freed (via self-vacate, completion, or force-removal):
\begin{enumerate}[leftmargin=*]
    \item The system queries \texttt{seat\_queue\_entries} for the oldest entry where \texttt{library\_id = L}, \texttt{status = 'WAITING'}, and seat preferences match $S$.
    \item If found, the entry is updated:
    $$\text{status} = \text{'OFFERED'}, \quad \text{offered\_seat\_id} = S, \quad \text{offer\_expires\_at} = \text{NOW}() + 2\text{ minutes}$$
    \item A high-priority push notification and STOMP message are delivered to the student.
    \item If the student claims within 120 seconds, the queue entry transitions to \texttt{CLAIMED} and a booking is committed.
    \item If 120 seconds elapse without claim, the 15-second background sweeper transitions the entry to \texttt{EXPIRED} and cascades the offer to candidate $\#2$.
\end{enumerate}

% ─────────────────────────────────────────────────────────────────────────────
% SECTION 8: API CONTRACTS & STOMP WEBSOCKET CHANNELS
% ─────────────────────────────────────────────────────────────────────────────
\section{API Contracts \& STOMP WebSocket Protocol}

\subsection{Core RESTful Resource Endpoints}

\begin{longtable}{p{0.12\textwidth} p{0.38\textwidth} p{0.15\textwidth} p{0.28\textwidth}}
\toprule
\textbf{Method} & \textbf{Endpoint Route} & \textbf{Auth Role} & \textbf{Description} \\
\midrule
\endfirsthead
\toprule
\textbf{Method} & \textbf{Endpoint Route} & \textbf{Auth Role} & \textbf{Description} \\
\midrule
\endhead
\bottomrule
\endfoot

\texttt{GET} & \texttt{/api/v1/libraries/search} & Public / Student & Scored PostGIS spatial search with LGD filters. \\
\addlinespace
\texttt{GET} & \texttt{/api/v1/libraries/\{id\}/seat-map} & Student / Owner & Returns complete 2D seat matrix and live desk states. \\
\addlinespace
\texttt{POST} & \texttt{/api/v1/bookings/freeze-seat} & \texttt{ROLE\_STUDENT} & Acquires 7-minute atomic Redis lock for desk hold. \\
\addlinespace
\texttt{POST} & \texttt{/api/v1/bookings/confirm} & \texttt{ROLE\_STUDENT} & Commits confirmed booking and generates dynamic QR pass. \\
\addlinespace
\texttt{POST} & \texttt{/api/v1/bookings/\{id\}/check-in} & Owner / Staff & Validates QR/passcode and transitions to \texttt{IN\_USE}. \\
\addlinespace
\texttt{POST} & \texttt{/api/v1/bookings/\{id\}/temporary-out} & \texttt{ROLE\_STUDENT} & Sets away status with reason and initiates away timer. \\
\addlinespace
\texttt{POST} & \texttt{/api/v1/bookings/\{id\}/return-back} & \texttt{ROLE\_STUDENT} & Resumes active study session and halts away stopwatch. \\
\addlinespace
\texttt{PATCH} & \texttt{/api/v1/bookings/\{id\}/reduce-time} & \texttt{ROLE\_STUDENT} & Shortens session early and re-credits daily quota. \\
\addlinespace
\texttt{POST} & \texttt{/api/v1/bookings/\{id\}/vacate-self} & \texttt{ROLE\_STUDENT} & Unilaterally frees desk and notifies FIFO queue. \\
\addlinespace
\texttt{POST} & \texttt{/api/v1/partner/walkin-assign} & Owner / Staff & Direct counter POS desk allocation (Cash / Dynamic UPI). \\
\addlinespace
\texttt{POST} & \texttt{/api/v1/partner/force-vacate} & Owner / Staff & 1-click administrative eviction of absent students. \\
\addlinespace
\texttt{POST} & \texttt{/api/v1/circulation/log-item} & Librarian & Records physical book loan or return. \\
\addlinespace
\texttt{POST} & \texttt{/api/v1/visitors/issue-pass} & Librarian / Kiosk & Issues 30-min Book Issue, Meeting, or Study pass. \\
\bottomrule
\end{longtable}

\subsection{STOMP WebSocket Real-Time Channels}
\begin{itemize}[leftmargin=*]
    \item \textbf{Library Floor Channel (\texttt{/topic/library/\{libraryId\}/seats}):} Broadcasts real-time desk state changes to all students viewing that library's floor map.
    \item \textbf{Student Private Session Channel (\texttt{/queue/student/\{studentId\}/session}):} Pushes private session updates, 15-minute ending reminders, and away warning sirens.
    \item \textbf{Librarian Command Alerts (\texttt{/topic/library/\{libraryId\}/admin-alerts}):} Alerts desk staff to excessive away occurrences ($>30$ min) and visitor 30-minute overstay violations.
\end{itemize}

% ─────────────────────────────────────────────────────────────────────────────
% SECTION 9: BACKGROUND SCHEDULERS & ASYNCHRONOUS DAEMONS
% ─────────────────────────────────────────────────────────────────────────────
\section{Background Schedulers \& Daemon Workers}

\begin{longtable}{p{0.28\textwidth} p{0.14\textwidth} p{0.50\textwidth}}
\toprule
\textbf{Daemon Worker Name} & \textbf{Cadence} & \textbf{Execution Logic \& Self-Healing Action} \\
\midrule
\endfirsthead
\toprule
\textbf{Daemon Worker Name} & \textbf{Cadence} & \textbf{Execution Logic \& Self-Healing Action} \\
\midrule
\endhead
\bottomrule
\endfoot

\textbf{7-Min Stale Lock Sweeper} & Every 30s & Scans desks with status \texttt{LOCKED} where Redis lock key has evicted. Reverts DB status to \texttt{AVAILABLE} and broadcasts delta. \\
\addlinespace
\textbf{No-Show Auto-Cancel Job} & Every 60s & Scans \texttt{BOOKED} sessions $>15$ mins past start time without check-in. Marks \texttt{CANCELLED\_NO\_SHOW} and triggers queue promotion. \\
\addlinespace
\textbf{Away Monitoring Sweeper} & Every 60s & Evaluates desks in \texttt{TEMPORARY\_OUT}: at 30 min, sends urgent warning alert; at 45 min, marks \texttt{FORCE\_VACATED} and frees desk. \\
\addlinespace
\textbf{15-Min Ending-Soon Notifier} & Every 60s & Identifies sessions ending in 15 minutes; sends WebSocket notification offering top-up extension (if queue is empty). \\
\addlinespace
\textbf{FIFO Queue Offer Sweeper} & Every 15s & Identifies \texttt{OFFERED} entries where \texttt{NOW() > offer\_expires\_at} (2-min TTL). Marks \texttt{EXPIRED} and promotes next candidate. \\
\addlinespace
\textbf{Visitor 30-Min Overtime Job} & Every 60s & Identifies active Book Issue passes with duration $>30$ mins. Pushes overtime alert to library entrance kiosk. \\
\addlinespace
\textbf{Circulation Overdue Job} & Daily (01:00) & Flags unreturned books beyond loan limit and suspends borrowing privileges. \\
\bottomrule
\end{longtable}

% ─────────────────────────────────────────────────────────────────────────────
% SECTION 10: DEPLOYMENT TOPOLOGY & DEVOPS ARCHITECTURE
% ─────────────────────────────────────────────────────────────────────────────
\section{Deployment Topology, Infrastructure \& DevOps}

\subsection{Containerized Infrastructure}
The platform is deployed using Docker containers orchestrated via Kubernetes / Docker Compose:
\begin{itemize}[leftmargin=*]
    \item \textbf{Edge Layer:} Caddy container handling automated Let's Encrypt TLS renewal and proxying port 80/443.
    \item \textbf{Backend Cluster:} Spring Boot application instances scaled horizontally behind Caddy round-robin load balancing.
    \item \textbf{State Layer:} PostgreSQL 15 container with persistent volume mounts, and Redis 7 in-memory cache container with AOF persistence.
\end{itemize}

\subsection{Disaster Recovery \& Backup Policy}
\begin{itemize}[leftmargin=*]
    \item \textbf{Recovery Point Objective (RPO):} $< 5\text{ minutes}$ achieved via automated PostgreSQL WAL archiving and hourly snapshot backups.
    \item \textbf{Recovery Time Objective (RTO):} $< 15\text{ minutes}$ achieved via automated container re-provisioning scripts and Flyway auto-migration on boot.
\end{itemize}

% ─────────────────────────────────────────────────────────────────────────────
% SECTION 11: CONCLUSION & SYSTEM ROADMAP
% ─────────────────────────────────────────────────────────────────────────────
\section{Conclusion \& System Roadmap}
The EduGlobin Platform High-Level Design (HLD) provides an exhaustive, resilient blueprint for operating high-concurrency study spaces across commercial, governmental, and academic domains. By pairing sub-second distributed locks (7-min atomic freeze) with automated fairness queues, real-time session tracking stopwatches, and digital temporary away protocols, the system eliminates seat hoarding and guarantees fair, transparent library access.

\end{document}
'''

def main():
    tex_file = "EduGlobin_Entire_Application_HLD.tex"
    pdf_file = "EduGlobin_Entire_Application_HLD.pdf"
    
    print(f"Generating {tex_file}...")
    content = get_tex_content()
    with open(tex_file, "w", encoding="utf-8") as f:
        f.write(content)
    print(f"Wrote {len(content)} characters to {tex_file}.")
    
    # Run pdflatex twice for Table of Contents and references
    for run in [1, 2]:
        print(f"\n--- Running pdflatex pass {run} ---")
        cmd = ["pdflatex", "-interaction=nonstopmode", tex_file]
        res = subprocess.run(cmd, capture_output=True, text=True)
        print(f"Pass {run} finished with code: {res.returncode}")
        if res.returncode != 0:
            print("ERROR occurred in pdflatex! Tail of stdout:")
            print(res.stdout[-1500:])
            return False
            
    if os.path.exists(pdf_file):
        size = os.path.getsize(pdf_file)
        print(f"\nSUCCESS! {pdf_file} generated successfully ({size} bytes).")
        return True
    else:
        print("\nERROR: PDF was not generated.")
        return False

if __name__ == "__main__":
    success = main()
    sys.exit(0 if success else 1)
