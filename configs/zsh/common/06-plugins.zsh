# Vendored in configs/zsh/plugins (linked to $XDG_CONFIG_HOME/zsh/plugins).
_dot_plugins="$XDG_CONFIG_HOME/zsh/plugins"

# Not for `zsh -ic CMD`: no prompt is drawn, and p10k would start gitstatus,
# whose lock file collides with a shell CMD `exec`s (same pid and second).
[[ -n $ZSH_EXECUTION_STRING ]] || source "$_dot_plugins/powerlevel10k/powerlevel10k.zsh-theme"
source "$_dot_plugins/zsh-autosuggestions/zsh-autosuggestions.plugin.zsh"
source "$_dot_plugins/zsh-vi-mode/zsh-vi-mode.plugin.zsh"

# Insert-mode keys. Rex claims ctrl+a, ctrl+h/j/k/l and most alt+letters, alt+,
# and alt+. (see `rex keymap`); these keys are ones it leaves to the shell.

# On an empty line, recall the previous command and apply widget $2 to it, if
# given. On a non-empty line, run the key's usual widget, $1.
_dot_recall_or() {
  if [[ -n $BUFFER ]]; then
    zle $1
    return
  fi
  zle up-history || return
  (( $# < 2 )) || zle $2
  CURSOR=$#BUFFER
}
_dot_drop_last_word() {
  local -a words=(${(z)BUFFER})
  BUFFER=${(j: :)words[1,-2]}
  [[ -z $BUFFER ]] || BUFFER+=' '
}
_dot_recall_last_command() { _dot_recall_or down-line-or-history }
_dot_recall_without_last_word() { _dot_recall_or backward-char _dot_drop_last_word }

# `...` becomes `../..`, and each further dot adds `/..`. Only at the start of
# a word, so ranges such as `a...b` are typed as is.
_dot_expand_dots() {
  setopt localoptions extendedglob
  if [[ $LBUFFER == (|*[[:space:]])..(/..)# ]]; then
    LBUFFER+=/..
  else
    zle self-insert
  fi
}

zle -N _dot_drop_last_word
zle -N _dot_recall_last_command
zle -N _dot_recall_without_last_word
zle -N _dot_expand_dots

# ctrl-q would otherwise be the terminal's XON, never reaching the shell.
setopt noflowcontrol

# zsh-vi-mode rebuilds the keymaps on init, so bind afterwards.
zvm_after_init_commands+=(
  "bindkey -M viins '^N' _dot_recall_last_command"      # previous command
  "bindkey -M viins '^B' _dot_recall_without_last_word" # ...minus its last word
  "bindkey -M viins '^Q' push-line-or-edit"             # park the line for one command
  "bindkey -M viins '^[m' insert-last-word"             # last argument; repeat for older
  "bindkey -M viins ' ' magic-space"                    # expand !!, !$, !?str? on space
  "bindkey -M viins '.' _dot_expand_dots"
)
# Must load last so it wraps every widget defined above.
source "$_dot_plugins/zsh-syntax-highlighting/zsh-syntax-highlighting.plugin.zsh"

unset _dot_plugins
