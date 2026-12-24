# Sourced by settings.json: set -- <Event>; . "$CLAUDE_PROJECT_DIR/.claude/kit-hook.sh"
# (POSIX `.` takes no arguments and dash ignores them: the event travels as the positional parameter $1.)
# Runs the kit binary for the event; without it, fetches it; if it cannot be fetched, says why and how to fix it.
# Sourced, not forked: one shell less per hook call. POSIX sh. Names are prefixed `_kh_`.
_kh_dir="${CLAUDE_PROJECT_DIR:-.}/.claude"
_kh_ver=
_kh_bin=
_kh_why=
if [ -f "$_kh_dir/bin.version" ]; then
  read -r _kh_ver < "$_kh_dir/bin.version" || :
  _kh_ver=${_kh_ver%%[[:space:]]*}
fi
if [ -n "$_kh_ver" ]; then
  case "$(uname -s 2>/dev/null)" in MINGW*|MSYS*|CYGWIN*) _kh_exe=kit.exe ;; *) _kh_exe=kit ;; esac
  _kh_bin="$_kh_dir/bin/$_kh_ver/$_kh_exe"
fi

if [ -n "$_kh_ver" ] && [ ! -x "$_kh_bin" ]; then
  # A failed fetch is not retried on every call: it leaves a marker for ten minutes.
  if [ -n "$(find "$_kh_dir/bin/.fetch-failed" -maxdepth 0 -mmin -10 2>/dev/null)" ]; then
    _kh_why="the last fetch of the kit binary failed minutes ago"
  elif ! _kh_why=$(sh "$_kh_dir/kit.sh" fetch 2>&1 >/dev/null); then
    mkdir -p "$_kh_dir/bin" 2>/dev/null && : > "$_kh_dir/bin/.fetch-failed"
  fi
elif [ -z "$_kh_ver" ]; then
  _kh_why="no .claude/bin.version"
fi

if [ -n "$_kh_ver" ] && [ -x "$_kh_bin" ]; then
  exec "$_kh_bin" hook "$1"
fi

printf 'The kit hooks cannot run: there is no kit binary (%s).\nFetch it: sh .claude/kit.sh fetch   (gh signed in with access to the kit repo).\n' "${_kh_why:-not fetched}" >&2
# Only PreToolUse blocks when in doubt.
if [ "$1" = PreToolUse ]; then exit 2; fi
exit 0
