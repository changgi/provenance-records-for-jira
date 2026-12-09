# Privacy policy — Provenance for Jira

_Last updated: 9 December 2026_

Provenance for Jira is an Atlassian Forge app. It runs entirely inside the
Atlassian site where it is installed.

## What the app stores

The app stores the following data in **Forge app storage (`@forge/kvs`) belonging
to the site where the app is installed**:

* the retention classification chosen for a Jira issue (record series code, confidence and the evidence terms that matched);
* disposition decisions, including the date, the decision, the rationale and the head hash of the audit chain;
* legal holds, including the reason and review date;
* the **Atlassian account ID** of the person who recorded each decision or hold, so that the audit trail shows who acted;
* an imported retention schedule, when a site administrator replaces the bundled one.

No other personal data is collected. Issue content is not copied out of Jira: the
app reads the issue (summary, description, status, resolution date) at the moment
it classifies or reviews it.

## Where the data goes

Nowhere else. The app has **no external servers, no analytics and no third-party
services**. Data is written to and read from the Forge storage of the site that
installed the app. The only outbound calls are to the Jira REST API of the same
site, with the permissions granted at installation.

## How long data is kept

Data stays for as long as the app is installed on the site. Removing
(uninstalling) the app deletes the app's Forge storage for that site. Records can
also be exported through the app's tools before uninstalling.

## Who can see it

Only users of the same Atlassian site who can open the relevant Jira issue or the
app's records page, and site administrators. The app does not share data between
sites.

## Your choices

A site administrator can uninstall the app at any time; a Jira administrator can
adjust the app's permissions in Atlassian Administration.

## Contact

Questions about this policy: **warpies@gmail.com**
