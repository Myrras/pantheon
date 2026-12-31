//! The GitHub provider against the real GitHub API, read-only.
//!
//! Opt-in: every test is `#[ignore]`d, so `cargo test` skips them; run them
//! with `just test-integration` (nightly in CI). They need the `gh` CLI and a
//! token in `INTEGRATION_TOKEN`; without the token each test says so and
//! returns. The target is merged PR #18 of this public repo, so a token with
//! read access to public repos is enough. Nothing here writes to GitHub: only the provider's read methods
//! are called.
//!
//! GitLab has no real-API test: its instance is internal and unreachable from
//! GitHub runners; `gitlab_provider.rs` covers it against a local double.
//!
//! The token never reaches an assertion message or a log line.

use std::sync::Once;

use argus_core::provider::{
    DiffRange, FileDiff, FileStatus, GithubProvider, ProviderId, ReviewProvider, ReviewRef,
    ReviewState,
};
use argus_core::store::Store;
use argus_core::{AccountState, Core, Settings};

const REPO: &str = "Myrras/pantheon";
/// A merged PR of two commits on top of `BASE`.
const PR: u64 = 18;
const TITLE: &str = "Fix the CI scripts check and group Dependabot security updates";
const HEAD: &str = "7a098ce20b4ea3b207934ef4adaac54f092b5ac6";
const BASE: &str = "dffc3fd2f3b65545c5630c7a27c7612ecb35a9b8";
const WORKFLOW: &str = ".github/workflows/integration.yml";

/// The provider on the integration token, or `None` (with a message) when
/// `INTEGRATION_TOKEN` is unset. The provider asks `gh auth token` for its
/// token, and `gh` answers that from `GH_TOKEN`, so the integration token is
/// handed over once through that variable. It is set once for the whole test
/// binary, before any provider runs.
fn provider() -> Option<GithubProvider> {
    static INIT: Once = Once::new();
    let token = std::env::var("INTEGRATION_TOKEN").unwrap_or_default();
    if token.trim().is_empty() {
        eprintln!(
            "skipped: INTEGRATION_TOKEN is not set (a GitHub token that can read public repos)"
        );
        return None;
    }
    INIT.call_once(|| std::env::set_var("GH_TOKEN", token.trim()));
    Some(GithubProvider::new("github.com", None))
}

fn pr(title: &str) -> ReviewRef {
    ReviewRef {
        provider: ProviderId::Github,
        host: "github.com".into(),
        repo: REPO.into(),
        number: PR,
        url: format!("https://github.com/{REPO}/pull/{PR}"),
        title: title.into(),
        author: String::new(),
        updated_at: None,
    }
}

fn paths(diff: &FileDiff) -> Vec<&str> {
    diff.files.iter().map(|f| f.path.as_str()).collect()
}

#[test]
#[ignore = "integration: real GitHub API, needs INTEGRATION_TOKEN; run with just test-integration"]
fn gh_is_installed_and_logged_in() {
    if provider().is_none() {
        return;
    }
    // Settings → Accounts as the app sees it: what `gh auth status` says
    // about github.com (`glab` may be missing; only GitHub is checked).
    let core = Core::with_cli(
        Store::in_memory().unwrap(),
        Settings::default(),
        "gh",
        "glab",
    );
    let accounts = core.list_accounts(true);
    let github = accounts
        .iter()
        .find(|a| a.provider == ProviderId::Github && a.host == "github.com");
    let state = github.map(|a| &a.state);
    assert!(
        !matches!(state, Some(AccountState::CliMissing { .. })),
        "the gh CLI is not installed"
    );
    assert_eq!(
        state,
        Some(&AccountState::LoggedIn),
        "gh has no login for github.com (is INTEGRATION_TOKEN valid?)"
    );
}

#[test]
#[ignore = "integration: real GitHub API, needs INTEGRATION_TOKEN; run with just test-integration"]
fn current_user_and_review_list_read() {
    let Some(gh) = provider() else { return };
    assert!(!gh.current_user().expect("current_user").is_empty());
    // Whose PRs these are depends on the token; only that the three searches
    // succeed and every item is a GitHub one.
    let list = gh.list_reviews().expect("list_reviews");
    assert!(list.iter().all(|r| r.provider == ProviderId::Github));
}

#[test]
#[ignore = "integration: real GitHub API, needs INTEGRATION_TOKEN; run with just test-integration"]
fn fetches_a_merged_pull_request() {
    let Some(gh) = provider() else { return };
    let detail = gh.fetch_review(&pr("")).expect("fetch_review");
    assert_eq!(detail.review.title, TITLE);
    assert_eq!(detail.review.author, "Myrras");
    assert_eq!(detail.review.repo, REPO);
    assert_eq!(detail.state, ReviewState::Merged);
    assert!(!detail.draft);
    assert_eq!(detail.head_sha, HEAD);
    assert_eq!(detail.base_sha, BASE);
    assert_eq!(detail.commits.len(), 2);
    assert!(detail
        .commits
        .iter()
        .any(|c| c.sha == HEAD && c.title == "Group Dependabot's security updates"));
    // A merged PR is nobody's to review any more.
    assert!(!detail.requested_from_me);

    let head = gh.fetch_head(&pr("")).expect("fetch_head");
    assert_eq!(
        (head.head_sha.as_str(), head.base_sha.as_str()),
        (HEAD, BASE)
    );
    assert_eq!(head.commits, detail.commits);
}

#[test]
#[ignore = "integration: real GitHub API, needs INTEGRATION_TOKEN; run with just test-integration"]
fn reads_the_files_of_a_pull_request() {
    let Some(gh) = provider() else { return };
    let diff = gh
        .fetch_files(
            &pr(TITLE),
            &DiffRange::Review {
                base: BASE.into(),
                head: HEAD.into(),
            },
        )
        .expect("fetch_files");
    assert_eq!(diff.head_sha, HEAD);
    assert_eq!(diff.base_sha, BASE, "merge base of the PR");
    assert!(!diff.truncated && !diff.base_approximate);
    assert_eq!(paths(&diff), [".github/dependabot.yml", WORKFLOW]);
    let ci = diff.files.iter().find(|f| f.path == WORKFLOW).unwrap();
    assert_eq!(ci.status, FileStatus::Modified);
    assert!(ci.additions > 0 && ci.deletions > 0);
    assert!(!ci.binary && !ci.too_large);
    assert!(ci.patch.as_deref().is_some_and(|p| p.starts_with("@@")));
    assert!(!ci.content_sha.is_empty());
}

#[test]
#[ignore = "integration: real GitHub API, needs INTEGRATION_TOKEN; run with just test-integration"]
fn compares_two_commits_and_reads_a_file() {
    let Some(gh) = provider() else { return };
    let r = pr(TITLE);
    let diff = gh
        .fetch_files(
            &r,
            &DiffRange::Compare {
                from: BASE.into(),
                to: HEAD.into(),
            },
        )
        .expect("compare");
    assert_eq!(
        (diff.base_sha.as_str(), diff.head_sha.as_str()),
        (BASE, HEAD)
    );
    assert!(paths(&diff).contains(&WORKFLOW));

    let justfile = gh.file_at(&r, HEAD, "justfile").expect("file_at");
    assert!(justfile.contains("test-ci"), "justfile lost test-ci");
    // The path is encoded for the API, including its directories.
    let wf = gh
        .file_at(&r, HEAD, WORKFLOW)
        .expect("file_at in a directory");
    assert!(wf.contains("name: Integration tests"));
    // A missing path is an error, not an empty file.
    assert!(gh.file_at(&r, HEAD, "no/such/file.txt").is_err());
}

#[test]
#[ignore = "integration: real GitHub API, needs INTEGRATION_TOKEN; run with just test-integration"]
fn reads_the_threads_of_a_pull_request() {
    let Some(gh) = provider() else { return };
    // The PR has no comments or reviews today, so the list is empty; the
    // assertion holds if some are added later (every thread has a note).
    let threads = gh.fetch_threads(&pr(TITLE)).expect("fetch_threads");
    assert!(threads.iter().all(|t| !t.notes.is_empty()));
}
