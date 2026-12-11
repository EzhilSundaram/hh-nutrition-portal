Product Concept Write-Up: H&H Nutrition Center — Lead-to-Coach CRM & Club Operations Portal
1. Product Vision & Purpose
A role-based web application hosted at app.hhnutritioncenter.in that manages the complete lifecycle of a nutrition club participant—from an initial walk-in or event prospect (Reference) to an active club consumer (New User / Personal User) and eventually an independent wellness leader (Associate / Coach). The system enforces strict hierarchical visibility so each leader only manages their direct downline/referrals while giving the Super Admin full center-wide oversight.

2. User Roles & Access Hierarchy (5 Login Tiers)
Role
Access Level & Visibility Scope
Core Permissions
1. Super Admin
Global (All Center Data)
View, filter, and manage all References, New Users, Personal Users, Associates, and Coaches across the entire center; approve or override role promotions; view full referral lineage.
2. Coach
Direct & Downline Hierarchy
Log new References; manage follow-ups; view all Coaches, Associates, Personal Users (PU), and New Users (NU) directly referred by them (and see referrer attribution across their tree); promote their direct NUs to PU/Associate and Associates to Coach.
3. Associate
Direct Referrals Only
Log new References; track follow-ups; view the New Users (NU) and Personal Users (PU) they directly brought into the club.
4. Personal User (PU)
Self-Service Member View
Access personal wellness tracker (BMI, protein, hydration goals), daily shake/tea bar menu, and personal club check-in history. (Focused on product consumption without business/team building).
5. New User (NU)
Onboarding / Trial View
Access initial wellness evaluation results, daily shake menu, and trial check-in tracker while under follow-up by their referring Coach or Associate.

3. Acquisition & Reference Capture Module
Coaches and Associates bring prospects into the center through offline and community activities. Before a prospect converts into a formal user login, they are logged as a Reference with standardized lead attributes:

Required Lead Fields:
Full Name
Mobile / WhatsApp Number (unique identifier to prevent duplicate entries)
Acquisition Method: Invitation, Afresh Party, Wellness Camp, Walk-In, Referral, Social Media / Other
Profession: (e.g., IT Professional, Homemaker, Student, Business Owner, Retired)
Health / Wellness Focus: (e.g., Weight Management, Energy & Stamina, Digestive Health, General Fitness, Lifestyle Habit Support)
Business Interest: Yes / No / Maybe (flags whether the prospect is interested in becoming an Associate/Coach later)
Referrer Attribution (Auto-Captured): Automatically tags the logged-in Referrer Name and Referrer Role (Coach or Associate).
Follow-Up Tracker:
Status tags (New Lead, Contacted, Trial Scheduled, Visited Club, Converted, Not Interested), next follow-up date, and quick call/meeting notes.
4. Lifecycle Progression Pipeline (Segregated Funnel)
Every individual progresses through four segregated stages with clear state transitions and audit history:

Plaintext


[Stage 1: Reference] 
       │  (First club visit / trial check-in completed)
       ▼
[Stage 2: New User (NU)] 
       │  (Completes trial & chooses path based on goals / Business Interest)
       ├──► [Stage 3A: Personal User (PU)]  ──► Regular wellness & shake consumer
       │
       └──► [Stage 3B: Associate]         ──► Starts bringing References & building volume
                   │  (Meets leadership / qualification criteria)
                   ▼
            [Stage 4: Coach]              ──► Full club leader managing Associates, PUs & NUs


Stage 1 — Reference (Prospect): Logged in the CRM by a Coach or Associate; does not have a portal login yet.
Stage 2 — New User (NU): Activated once the Reference visits the club or begins a trial program. Receives a basic NU login. Displays clear attribution: "Referred by: [Name] ([Coach/Associate])".
Stage 3 — Split Path (Personal User OR Associate):
Personal User (PU): For members focused solely on personal health and daily nutrition consumption.
Associate: For members who express Business Interest and begin inviting new References to camps, Afresh parties, or the club.
Stage 4 — Coach: Promoted from Associate once leadership milestones are met. Unlocks full downline visibility across their referred Coaches, Associates, PUs, and NUs.
5. Visibility, Attribution & Dashboard Rules
Referrer Attribution Badge: On every New User (NU), Personal User (PU), and Associate profile card, the system explicitly displays:
Direct Referrer Name (e.g., Ezhilarasi S.)
Referrer Role (e.g., Coach or Associate)
Acquisition Method (e.g., Afresh Party)
Coach Dashboard View:
Pipeline Summary Cards: Segregated counts for My References, New Users (NU), Personal Users (PU), Associates, and Coaches referred by them.
Direct vs. Team Filter: Coaches can filter to view only Direct referrals (people they personally brought in) or their broader downline, with clear badges distinguishing who referred each NU.
Super Admin Dashboard View:
Center-wide funnel metrics showing conversion rates across Reference → New User → PU / Associate → Coach, top-performing acquisition methods (Afresh Party vs. Camp vs. Invitation), and full user directory management.

