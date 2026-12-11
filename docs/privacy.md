# Privacy Policy

**Last updated:** December 11, 2026

## 1. Overview

AI-YTA ("we", "our", "the Service") is an automated video creation and publishing tool operated by the channel owner for their own social media channels. This Privacy Policy explains what data we collect, how we use it, and your rights.

## 2. Data We Collect

### 2.1 Data You Provide
- **API Credentials**: OAuth tokens, API keys, and secrets for TikTok, YouTube, and Instagram — stored locally in your `.env` file
- **Channel Configuration**: Channel IDs, publishing schedules, content preferences

### 2.2 Data We Do NOT Collect
- **No viewer data**: We do not track, store, or analyze viewer demographics, watch history, or engagement metrics beyond what platforms provide in their official analytics
- **No personal information**: We do not collect names, emails, locations, or device identifiers
- **No cookies or tracking pixels**: The Service does not deploy any tracking technologies

## 3. How We Use Data

| Data Type | Purpose |
|-----------|---------|
| API Credentials | Authenticate with platform APIs to publish videos |
| Channel Config | Schedule and customize content generation |
| Generated Content | Create scripts, render videos, post to platforms |

## 4. Data Storage & Security

- **Local-only storage**: All credentials and data remain on your machine/server
- **No cloud database**: We do not use external databases or cloud storage for your data
- **Encryption at rest**: Recommended to use OS-level disk encryption
- **Environment variables**: Credentials loaded from `.env` file (gitignored)

## 5. Third-Party Services

The Service interacts with these platforms via their official APIs:

| Platform | Data Shared | Purpose |
|----------|-------------|---------|
| TikTok | Video file, caption, hashtags | Publish via Content Posting API |
| YouTube | Video file, title, description | Publish via YouTube Data API v3 |
| Instagram | Video file, caption | Publish via Instagram Graph API |
| OpenAI | Prompt text (scripts) | Generate scripts via GPT API |
| Edge-TTS | Text content | Generate voiceovers locally |

**We do not sell, rent, or share your data with any third parties beyond what is required to publish your content.**

## 6. Data Retention

- **API tokens**: Stored until you revoke or rotate them
- **Generated content**: Temporary files cleaned up after publishing
- **Logs**: Local logs rotated; no long-term retention

You can delete all local data by removing the project directory.

## 7. Your Rights

Since no personal data is collected from you or viewers, traditional data subject rights (access, rectification, erasure) are not applicable. You have full control over:
- Your API credentials (revoke anytime in platform developer console)
- Your generated content (delete from platforms anytime)
- The Service itself (uninstall by deleting the directory)

## 8. Children's Privacy

The Service does not knowingly collect data from children under 13. Content generated is for general audiences.

## 9. Changes to This Policy

Updates will be posted to this page with a new "Last updated" date. Continued use constitutes acceptance.

## 10. Contact

For privacy questions, open a GitHub Issue in the AI-YTA repository.