" ##############################################################################
" Vim / NVim configuration
" ##############################################################################

set nocompatible
set number
:filetype on
syntax enable
set showmatch
set wrap
set textwidth=120
set hlsearch
set ruler
set cursorline
set tabstop=2
set softtabstop=2
set shiftwidth=2
set expandtab
set smarttab
set autoindent

set termguicolors
syntax enable

" Visual aids: whitespace markers, thin split lines, ruler at textwidth
if !has("nvim")
  set encoding=utf-8
endif
set scrolloff=5
set sidescrolloff=5
set colorcolumn=+1
set list
set listchars=tab:→\ ,trail:·,nbsp:␣,extends:›,precedes:‹
let &fillchars = "vert:│,fold:─,eob: "
let &showbreak = "↪ "
set breakindent
set wildmenu
" Info bar on top (tabline), bottom row left for the : command line only.
" Horizontal splits still get a statusline between windows.
set showtabline=2
set laststatus=0
set noshowmode
set ttimeout
set ttimeoutlen=10
set noruler
if exists("+showcmdloc")
  set showcmd
  set showcmdloc=tabline
endif

" Bar cursor in insert mode, underline in replace mode (Neovim does this itself)
if !has("nvim")
  let &t_SI = "\e[6 q"
  let &t_SR = "\e[4 q"
  let &t_EI = "\e[2 q"
endif

" Top bar: coloured mode pill, file, flags | tabs | filetype, encoding, position
let s:stl_modes = {
      \ "n": ["NORMAL", "StlNormal"],
      \ "i": ["INSERT", "StlInsert"],
      \ "t": ["TERMINAL", "StlInsert"],
      \ "R": ["REPLACE", "StlReplace"],
      \ "v": ["VISUAL", "StlVisual"],
      \ "V": ["V-LINE", "StlVisual"],
      \ "\<C-v>": ["V-BLOCK", "StlVisual"],
      \ "s": ["SELECT", "StlVisual"],
      \ "S": ["S-LINE", "StlVisual"],
      \ "\<C-s>": ["S-BLOCK", "StlVisual"],
      \ "c": ["COMMAND", "StlCommand"],
      \ }

function! DotfilesStatusLine() abort
  if get(g:, "statusline_winid", win_getid()) != win_getid()
    return "%#StlMeta# %<%f %m%r%="
  endif
  let [l:name, l:group] = get(s:stl_modes, mode()[0], ["NORMAL", "StlNormal"])
  return "%#" . l:group . "# %<%f %m%r%="
endfunction
set statusline=%!DotfilesStatusLine()

function! DotfilesTabLine() abort
  let [l:name, l:group] = get(s:stl_modes, mode()[0], ["NORMAL", "StlNormal"])
  let l:hl = "%#" . l:group . "#"
  let l:tabs = ""
  if tabpagenr("$") > 1
    for l:t in range(1, tabpagenr("$"))
      let l:tabs .= (l:t == tabpagenr() ? "%#StlFile#" : l:hl) . "%" . l:t . "T " . l:t . " "
    endfor
    let l:tabs .= "%T" . l:hl
  endif
  return l:hl . " " . l:name . " │ %<%{expand('%:~:.') != '' ? expand('%:~:.') : '[No Name]'} "
        \ . "%{&modified ? '[+] ' : ''}%{&readonly ? '[RO] ' : ''}"
        \ . "%=%S " . l:tabs
        \ . " %{&filetype != '' ? &filetype : 'text'} │ %{&fenc != '' ? &fenc : &enc} │ %{&ff} │ "
        \ . "%{line('.')}:%{col('.')} %{line('.') * 100 / line('$')}%% "
endfunction
set tabline=%!DotfilesTabLine()

" The : command line row takes the current mode colour, like the top bar
function! DotfilesMsgArea() abort
  let [l:name, l:group] = get(s:stl_modes, mode()[0], ["NORMAL", "StlNormal"])
  execute "highlight! link MsgArea " . l:group
  " Apply the new link, then repaint the row (Vim leaves an untouched row as is)
  redraw
  if mode()[0] !=# "c"
    echo ""
  endif
endfunction

augroup dotfiles_tabline
  autocmd!
  autocmd VimEnter,ModeChanged * call DotfilesMsgArea()
  autocmd CursorMoved,CursorMovedI,TextChanged,TextChangedI,BufWritePost * redrawtabline
augroup END

if exists("##ModeChanged")
  augroup dotfiles_statusline
    autocmd!
    autocmd ModeChanged * redrawtabline | redrawstatus
  augroup END
endif

" ##############################################################################
" Monokai colorscheme (inlined from crusoexia/vim-monokai, MIT license)
" https://github.com/crusoexia/vim-monokai
" ##############################################################################

if !has("gui_running") && &t_Co < 256
  finish
endif

if ! exists("g:monokai_gui_italic")
    let g:monokai_gui_italic = 0
endif

if ! exists("g:monokai_term_italic")
    let g:monokai_term_italic = 0
endif

let g:monokai_termcolors = 256

set background=dark
hi clear

if exists("syntax_on")
  syntax reset
endif

let colors_name = "monokai"

function! s:h(group, style)
  let s:ctermformat = "NONE"
  let s:guiformat = "NONE"
  if has_key(a:style, "format")
    let s:ctermformat = a:style.format
    let s:guiformat = a:style.format
  endif
  if g:monokai_term_italic == 0
    let s:ctermformat = substitute(s:ctermformat, ",italic", "", "")
    let s:ctermformat = substitute(s:ctermformat, "italic,", "", "")
    let s:ctermformat = substitute(s:ctermformat, "italic", "", "")
  endif
  if g:monokai_gui_italic == 0
    let s:guiformat = substitute(s:guiformat, ",italic", "", "")
    let s:guiformat = substitute(s:guiformat, "italic,", "", "")
    let s:guiformat = substitute(s:guiformat, "italic", "", "")
  endif
  if g:monokai_termcolors == 16
    let l:ctermfg = (has_key(a:style, "fg") ? a:style.fg.cterm16 : "NONE")
    let l:ctermbg = (has_key(a:style, "bg") ? a:style.bg.cterm16 : "NONE")
  else
    let l:ctermfg = (has_key(a:style, "fg") ? a:style.fg.cterm : "NONE")
    let l:ctermbg = (has_key(a:style, "bg") ? a:style.bg.cterm : "NONE")
  end
  execute "highlight" a:group
    \ "guifg="   (has_key(a:style, "fg")      ? a:style.fg.gui   : "NONE")
    \ "guibg="   (has_key(a:style, "bg")      ? a:style.bg.gui   : "NONE")
    \ "guisp="   (has_key(a:style, "sp")      ? a:style.sp.gui   : "NONE")
    \ "gui="     (!empty(s:guiformat) ? s:guiformat   : "NONE")
    \ "ctermfg=" . l:ctermfg
    \ "ctermbg=" . l:ctermbg
    \ "cterm="   (!empty(s:ctermformat) ? s:ctermformat   : "NONE")
endfunction

" Palettes
let s:white       = { "gui": "#E8E8E3", "cterm": "252" }
let s:white2      = { "gui": "#d8d8d3", "cterm": "250" }
let s:black       = { "gui": "#272822", "cterm": "234" }
let s:lightblack  = { "gui": "#2D2E27", "cterm": "235" }
let s:lightblack2 = { "gui": "#383a3e", "cterm": "236" }
let s:lightblack3 = { "gui": "#3f4145", "cterm": "237" }
let s:darkblack   = { "gui": "#211F1C", "cterm": "233" }
let s:br_grey     = { "gui": "#a1a29c", "cterm": "243" }
let s:grey        = { "gui": "#8F908A", "cterm": "243" }
let s:lightgrey   = { "gui": "#575b61", "cterm": "237" }
let s:darkgrey    = { "gui": "#64645e", "cterm": "239" }
let s:warmgrey    = { "gui": "#75715E", "cterm": "59" }

let s:pink        = { "gui": "#F92772", "cterm": "197" }
let s:green       = { "gui": "#A6E22D", "cterm": "148" }
let s:aqua        = { "gui": "#66d9ef", "cterm": "81" }
let s:yellow      = { "gui": "#E6DB74", "cterm": "186" }
let s:orange      = { "gui": "#FD9720", "cterm": "208" }
let s:purple      = { "gui": "#ae81ff", "cterm": "141" }
let s:red         = { "gui": "#e73c50", "cterm": "196" }
let s:purered     = { "gui": "#ff0000", "cterm": "52" }
let s:darkred     = { "gui": "#5f0000", "cterm": "52" }

let s:addfg       = { "gui": "#d7ffaf", "cterm": "193" }
let s:addbg       = { "gui": "#5f875f", "cterm": "65" }
let s:delfg       = { "gui": "#ff8b8b", "cterm": "210" }
let s:delbg       = { "gui": "#f75f5f", "cterm": "124" }
let s:changefg    = { "gui": "#d7d7ff", "cterm": "189" }
let s:changebg    = { "gui": "#5f5f87", "cterm": "60" }

let s:cyan        = { "gui": "#A1EFE4", "cterm": "159" }
let s:br_green    = { "gui": "#9EC400", "cterm": "148" }
let s:br_yellow   = { "gui": "#E7C547", "cterm": "221" }
let s:br_blue     = { "gui": "#7AA6DA", "cterm": "110" }
let s:br_purple   = { "gui": "#B77EE0", "cterm": "140" }
let s:br_cyan     = { "gui": "#54CED6", "cterm": "80" }
let s:br_white    = { "gui": "#FFFFFF", "cterm": "16" }

" editor
call s:h("Normal",        { "fg": s:white,      "bg": s:black })
call s:h("ColorColumn",   {                     "bg": s:lightblack })
call s:h("Conceal",       { "fg": s:grey })
call s:h("Cursor",        { "fg": s:black,      "bg": s:white })
call s:h("CursorColumn",  {                     "bg": s:lightblack2 })
call s:h("CursorLine",    {                     "bg": s:lightblack2 })
call s:h("NonText",       { "fg": s:lightgrey })
call s:h("Visual",        {                     "bg": s:lightgrey })
call s:h("Search",        { "fg": s:black,      "bg": s:yellow })
call s:h("MatchParen",    { "fg": s:purple,                           "format": "bold" })
call s:h("Question",      { "fg": s:yellow })
call s:h("ModeMsg",       { "fg": s:yellow })
call s:h("MoreMsg",       { "fg": s:yellow })
call s:h("ErrorMsg",      { "fg": s:black,      "bg": s:red,          "format": "standout" })
call s:h("WarningMsg",    { "fg": s:red })
call s:h("VertSplit",     { "fg": s:darkgrey,   "bg": s:darkblack })
call s:h("WinSeparator",  { "fg": s:darkgrey,   "bg": s:darkblack })
call s:h("LineNr",        { "fg": s:grey,       "bg": s:lightblack })
call s:h("CursorLineNr",  { "fg": s:orange,     "bg": s:lightblack })
call s:h("SignColumn",    {                     "bg": s:lightblack })

" statusline
call s:h("StatusLine",    { "fg": s:black,      "bg": s:lightgrey })
call s:h("StatusLineNC",  { "fg": s:lightgrey,  "bg": s:darkblack })
call s:h("TabLine",       { "fg": s:lightgrey,  "bg": s:lightblack })
call s:h("TabLineSel",    { "fg": s:darkblack,  "bg": s:warmgrey,     "format": "bold" })
call s:h("TabLineFill",   { "bg": s:lightblack })
call s:h("User1",         { "fg": s:yellow,     "bg": s:lightgrey,    "format": "bold" })
call s:h("User2",         { "fg": s:orange,     "bg": s:lightgrey,    "format": "bold" })
call s:h("User3",         { "fg": s:purple,     "bg": s:lightgrey,    "format": "bold" })
call s:h("User4",         { "fg": s:aqua,       "bg": s:lightgrey,    "format": "bold" })

" spell
call s:h("SpellBad",      { "fg": s:red,                              "format": "undercurl" })
call s:h("SpellCap",      { "fg": s:purple,                           "format": "underline" })
call s:h("SpellRare",     { "fg": s:aqua,                             "format": "underline" })
call s:h("SpellLocal",    { "fg": s:pink,                             "format": "underline" })

" misc
call s:h("SpecialKey",    { "fg": s:pink })
call s:h("Title",         { "fg": s:yellow })
call s:h("Directory",     { "fg": s:aqua })

" diff
call s:h("DiffAdd",       { "fg": s:addfg,      "bg": s:addbg })
call s:h("DiffDelete",    { "fg": s:delfg,      "bg": s:delbg })
call s:h("DiffChange",    { "fg": s:changefg,   "bg": s:changebg })
call s:h("DiffText",      { "fg": s:black,      "bg": s:aqua })

" fold
call s:h("Folded",        { "fg": s:warmgrey,   "bg": s:darkblack })
call s:h("FoldColumn",    {                     "bg": s:darkblack })

" popup menu
call s:h("Pmenu",         { "fg": s:white2,     "bg": s:darkblack })
call s:h("PmenuSel",      { "fg": s:aqua,       "bg": s:darkblack,        "format": "reverse,bold" })
call s:h("PmenuThumb",    { "fg": s:lightblack, "bg": s:grey })

" floating
call s:h("NormalFloat",   { "fg": s:white2,     "bg": s:darkblack })

" Generic Syntax Highlighting
call s:h("Constant",      { "fg": s:purple })
call s:h("Number",        { "fg": s:purple })
call s:h("Float",         { "fg": s:purple })
call s:h("Boolean",       { "fg": s:purple })
call s:h("Character",     { "fg": s:yellow })
call s:h("String",        { "fg": s:yellow })

call s:h("Type",          { "fg": s:aqua })
call s:h("Structure",     { "fg": s:aqua })
call s:h("StorageClass",  { "fg": s:aqua })
call s:h("Typedef",       { "fg": s:aqua })

call s:h("Identifier",    { "fg": s:green })
call s:h("Function",      { "fg": s:green })

call s:h("Statement",     { "fg": s:pink })
call s:h("Operator",      { "fg": s:pink })
call s:h("Label",         { "fg": s:pink })
call s:h("Keyword",       { "fg": s:pink })

call s:h("PreProc",       { "fg": s:green })
call s:h("Include",       { "fg": s:pink })
call s:h("Define",        { "fg": s:pink })
call s:h("Macro",         { "fg": s:green })
call s:h("PreCondit",     { "fg": s:green })

call s:h("Special",       { "fg": s:purple })
call s:h("SpecialChar",   { "fg": s:pink })
call s:h("Delimiter",     { "fg": s:pink })
call s:h("SpecialComment",{ "fg": s:aqua })
call s:h("Tag",           { "fg": s:pink })

call s:h("Todo",          { "fg": s:orange,   "format": "bold,italic" })
call s:h("Comment",       { "fg": s:warmgrey, "format": "italic" })

call s:h("Underlined",    { "fg": s:green })
call s:h("Ignore",        {})
call s:h("Error",         { "fg": s:purered, "bg": s:lightblack3 })

" TreeSitter (neovim)
if has('nvim')
call s:h("@variable.builtin",             { "fg": s:purple })
call s:h("@variable.parameter",           { "fg": s:orange })
call s:h("@variable.parameter.builtin",   { "fg": s:orange })

call s:h("@constant",               { "fg": s:orange })
call s:h("@constant.builtin",       { "fg": s:aqua })

call s:h("@string.regexp",          { "fg": s:yellow })

call s:h("@character.special",      { "fg": s:purple })

call s:h("@type",                   { "fg": s:aqua, "format": "italic" })
call s:h("@type.builtin",           { "fg": s:aqua })

call s:h("@attribute",              { "fg": s:purple })
call s:h("@attribute.builtin",      { "fg": s:purple })

call s:h("@function",               { "fg": s:white })
call s:h("@function.call",          { "fg": s:green })
call s:h("@function.method",        { "fg": s:green })
call s:h("@function.method.call",   { "fg": s:green })
call s:h("@constructor",            { "fg": s:aqua, "format": "italic" })

call s:h("@keyword",                { "fg": s:pink })

call s:h("@punctuation.delimiter",  { "fg": s:white })
call s:h("@punctuation.bracket",    { "fg": s:white })
call s:h("@punctuation.special",    { "fg": s:purple })

call s:h("@tag",                    { "fg": s:pink })
call s:h("@tag.builtin",            { "fg": s:pink })
call s:h("@tag.attribute",          { "fg": s:green })
call s:h("@tag.delimiter",          { "fg": s:white })
endif

" NerdTree
call s:h("NERDTreeOpenable",        { "fg": s:yellow })
call s:h("NERDTreeClosable",        { "fg": s:yellow })
call s:h("NERDTreeHelp",            { "fg": s:yellow })
call s:h("NERDTreeBookmarksHeader", { "fg": s:pink })
call s:h("NERDTreeBookmarksLeader", { "fg": s:black })
call s:h("NERDTreeBookmarkName",    { "fg": s:yellow })
call s:h("NERDTreeCWD",             { "fg": s:pink })
call s:h("NERDTreeUp",              { "fg": s:white })
call s:h("NERDTreeDirSlash",        { "fg": s:grey })
call s:h("NERDTreeDir",             { "fg": s:grey })

" Syntastic
hi! link SyntasticErrorSign Error
call s:h("SyntasticWarningSign",    { "fg": s:lightblack, "bg": s:orange })

" coc
hi! link CocErrorSign Error
call s:h("CocErrorHighlight",       { "fg": s:red, "format": "undercurl" })
call s:h("CocErrorFloat",           { "fg": s:purered, "bg": s:lightblack3 })

call s:h("CocWarningSign",          { "fg": s:orange, "bg": s:lightblack })
call s:h("CocWarningHighlight",     { "fg": s:orange, "format": "undercurl" })
call s:h("CocWarningFloat",         { "fg": s:orange, "bg": s:lightblack3 })

call s:h("CocInfoSign",             { "fg": s:orange, "bg": s:lightblack3 })
call s:h("CocInfoHighlight",        { "fg": s:orange, "format": "undercurl" })
call s:h("CocInfoFloat",            { "fg": s:aqua, "bg": s:lightblack3 })

call s:h("CocHintSign",             { "fg": s:orange, "bg": s:lightblack3 })
call s:h("CocHintHighlight",        { "fg": s:orange, "format": "undercurl" })
call s:h("CocHintFloat",            { "fg": s:aqua, "bg": s:lightblack3 })

" Language highlight
call s:h("jpropertiesIdentifier",   { "fg": s:pink })
call s:h("vimCommand",              { "fg": s:pink })

" Javascript
call s:h("jsClassKeyword",      { "fg": s:aqua, "format": "italic" })
call s:h("jsGlobalObjects",     { "fg": s:aqua, "format": "italic" })
call s:h("jsFuncName",          { "fg": s:green })
call s:h("jsThis",              { "fg": s:orange, "format": "italic" })
call s:h("jsObjectKey",         { "fg": s:white })
call s:h("jsFunctionKey",       { "fg": s:green })
call s:h("jsPrototype",         { "fg": s:aqua })
call s:h("jsExceptions",        { "fg": s:aqua })
call s:h("jsFutureKeys",        { "fg": s:aqua })
call s:h("jsBuiltins",          { "fg": s:aqua })
call s:h("jsStatic",            { "fg": s:aqua })
call s:h("jsSuper",             { "fg": s:orange, "format": "italic" })
call s:h("jsFuncArgRest",       { "fg": s:purple, "format": "italic" })
call s:h("jsFuncArgs",          { "fg": s:orange, "format": "italic" })
call s:h("jsStorageClass",      { "fg": s:aqua, "format": "italic" })
call s:h("jsDocTags",           { "fg": s:aqua,   "format": "italic" })
call s:h("jsFunction",          { "fg": s:aqua,   "format": "italic" })

" Typescript
call s:h("typescriptBraces",              { "fg": s:white })
call s:h("typescriptParens",              { "fg": s:white })
call s:h("typescriptOperator",            { "fg": s:pink })
call s:h("typescriptEndColons",           { "fg": s:white })
call s:h("typescriptModule",              { "fg": s:aqua })
call s:h("typescriptPredefinedType",      { "fg": s:aqua })
call s:h("typescriptImport",              { "fg": s:pink })
call s:h("typescriptExport",              { "fg": s:pink })
call s:h("typescriptIdentifier",          { "fg": s:orange, "format": "italic" })
call s:h("typescriptVariable",            { "fg": s:aqua })
call s:h("typescriptCastKeyword",         { "fg": s:pink })
call s:h("typescriptAmbientDeclaration",  { "fg": s:pink })
call s:h("typescriptTestGlobal",          { "fg": s:pink })
call s:h("typescriptFuncKeyword",         { "fg": s:aqua })
call s:h("typescriptFuncTypeArrow",       { "fg": s:aqua })
call s:h("typescriptFuncType",            { "fg": s:orange, "format": "italic" })
call s:h("typescriptFuncName",            { "fg": s:green })
call s:h("typescriptArrowFuncArg",        { "fg": s:orange, "format": "italic" })
call s:h("typescriptCall",                { "fg": s:orange, "format": "italic" })
call s:h("typescriptClassKeyword",        { "fg": s:aqua,   "format": "italic" })
call s:h("typescriptClassName",           { "fg": s:white })
call s:h("typescriptClassHeritage",       { "fg": s:white })
call s:h("typescriptInterfaceKeyword",    { "fg": s:aqua,   "format": "italic" })
call s:h("typescriptInterfaceName",       { "fg": s:white })
call s:h("typescriptObjectLabel",         { "fg": s:green })
call s:h("typescriptMember",              { "fg": s:green })
call s:h("typescriptTypeReference",       { "fg": s:purple, "format": "italic" })
call s:h("typescriptTypeParameter",       { "fg": s:purple, "format": "italic" })
call s:h("typescriptOptionalMark",        { "fg": s:pink })
call s:h("tsxAttrib",                     { "fg": s:green })
call s:h("tsxTagName",                    { "fg": s:pink })

" Dart
call s:h("dartStorageClass",    { "fg": s:pink })
call s:h("dartExceptions",      { "fg": s:pink })
call s:h("dartConditional",     { "fg": s:pink })
call s:h("dartRepeat",          { "fg": s:pink })
call s:h("dartTypedef",         { "fg": s:pink })
call s:h("dartKeyword",         { "fg": s:pink })
call s:h("dartConstant",        { "fg": s:purple })
call s:h("dartBoolean",         { "fg": s:purple })
call s:h("dartCoreType",        { "fg": s:aqua })
call s:h("dartType",            { "fg": s:aqua })

" HTML
call s:h("htmlTag",             { "fg": s:white })
call s:h("htmlEndTag",          { "fg": s:white })
call s:h("htmlTagName",         { "fg": s:pink })
call s:h("htmlArg",             { "fg": s:green })
call s:h("htmlSpecialChar",     { "fg": s:purple })

" XML
call s:h("xmlTag",              { "fg": s:pink })
call s:h("xmlEndTag",           { "fg": s:pink })
call s:h("xmlTagName",          { "fg": s:orange })
call s:h("xmlAttrib",           { "fg": s:green })

" JSX
call s:h("jsxTag",              { "fg": s:white })
call s:h("jsxCloseTag",         { "fg": s:white })
call s:h("jsxCloseString",      { "fg": s:white })
call s:h("jsxPunct",            { "fg": s:white })
call s:h("jsxClosePunct",       { "fg": s:white })
call s:h("jsxTagName",          { "fg": s:pink })
call s:h("jsxComponentName",    { "fg": s:pink })
call s:h("jsxAttrib",           { "fg": s:green })
call s:h("jsxEqual",            { "fg": s:white })
call s:h("jsxBraces",           { "fg": s:white })

" CSS
call s:h("cssProp",             { "fg": s:yellow })
call s:h("cssUIAttr",           { "fg": s:yellow })
call s:h("cssFunctionName",     { "fg": s:aqua })
call s:h("cssColor",            { "fg": s:purple })
call s:h("cssPseudoClassId",    { "fg": s:purple })
call s:h("cssClassName",        { "fg": s:green })
call s:h("cssValueLength",      { "fg": s:purple })
call s:h("cssCommonAttr",       { "fg": s:pink })
call s:h("cssBraces" ,          { "fg": s:white })
call s:h("cssClassNameDot",     { "fg": s:pink })
call s:h("cssURL",              { "fg": s:orange, "format": "underline,italic" })

" LESS
call s:h("lessVariable",        { "fg": s:green })

" SASS
call s:h("sassMixing",          { "fg": s:aqua })
call s:h("sassMixin",           { "fg": s:aqua })
call s:h("sassFunctionDecl",    { "fg": s:aqua })
call s:h("sassReturn",          { "fg": s:aqua })
call s:h("sassClass",           { "fg": s:green })
call s:h("sassClassChar",       { "fg": s:pink })
call s:h("sassIdChar",          { "fg": s:pink })
call s:h("sassControl",         { "fg": s:aqua })
call s:h("sassFor",             { "fg": s:aqua })

" ruby
call s:h("rubyInterpolationDelimiter",  {})
call s:h("rubyInstanceVariable",        {})
call s:h("rubyGlobalVariable",          {})
call s:h("rubyClassVariable",           {})
call s:h("rubyPseudoVariable",          {})
call s:h("rubyFunction",                { "fg": s:green })
call s:h("rubyStringDelimiter",         { "fg": s:yellow })
call s:h("rubyRegexp",                  { "fg": s:yellow })
call s:h("rubyRegexpDelimiter",         { "fg": s:yellow })
call s:h("rubySymbol",                  { "fg": s:purple })
call s:h("rubyEscape",                  { "fg": s:purple })
call s:h("rubyInclude",                 { "fg": s:pink })
call s:h("rubyOperator",                { "fg": s:pink })
call s:h("rubyControl",                 { "fg": s:pink })
call s:h("rubyClass",                   { "fg": s:pink })
call s:h("rubyDefine",                  { "fg": s:pink })
call s:h("rubyException",               { "fg": s:pink })
call s:h("rubyRailsARAssociationMethod",{ "fg": s:orange })
call s:h("rubyRailsARMethod",           { "fg": s:orange })
call s:h("rubyRailsRenderMethod",       { "fg": s:orange })
call s:h("rubyRailsMethod",             { "fg": s:orange })
call s:h("rubyConstant",                { "fg": s:aqua })
call s:h("rubyBlockArgument",           { "fg": s:orange })
call s:h("rubyBlockParameter",          { "fg": s:orange })

" eruby
call s:h("erubyDelimiter",              {})
call s:h("erubyRailsMethod",            { "fg": s:aqua })

" c
call s:h("cLabel",                      { "fg": s:pink })
call s:h("cStructure",                  { "fg": s:aqua })
call s:h("cStorageClass",               { "fg": s:pink })
call s:h("cInclude",                    { "fg": s:pink })
call s:h("cDefine",                     { "fg": s:pink })
call s:h("cSpecial",                    { "fg": s:purple })

" Markdown
call s:h("markdownCode",       { "fg": s:purple, "format": "italic" } )
call s:h("markdownListMarker", { "fg": s:purple                     } )

" vim-notes
call s:h("notesTitle",        { "fg": s:aqua,        "format": "bold"        } )
call s:h("notesAtxMarker",    { "fg": s:pink,        "format": "italic,bold" } )
call s:h("notesShortHeading", { "fg": s:white,       "format": "bold"        } )
call s:h("notesListBullet",   { "fg": s:purple                               } )
call s:h("notesListNumber",   { "fg": s:purple,      "format": "italic"      } )
call s:h("notesBold",         {                      "format": "bold"        } )
call s:h("notesDoneMarker",   { "fg": s:green                                } )

" Terminal Colors
if has('nvim')
  let g:terminal_color_0  = s:black.gui
  let g:terminal_color_1  = s:red.gui
  let g:terminal_color_2  = s:green.gui
  let g:terminal_color_3  = s:yellow.gui
  let g:terminal_color_4  = s:aqua.gui
  let g:terminal_color_5  = s:purple.gui
  let g:terminal_color_6  = s:cyan.gui
  let g:terminal_color_7  = s:white.gui
  let g:terminal_color_8  = s:darkgrey.gui
  let g:terminal_color_9  = s:pink.gui
  let g:terminal_color_10 = s:br_green.gui
  let g:terminal_color_11 = s:br_yellow.gui
  let g:terminal_color_12 = s:br_blue.gui
  let g:terminal_color_13 = s:br_purple.gui
  let g:terminal_color_14 = s:br_cyan.gui
  let g:terminal_color_15 = s:br_white.gui
else
  let g:terminal_ansi_colors = [
        \ s:black.gui,
        \ s:red.gui,
        \ s:green.gui,
        \ s:yellow.gui,
        \ s:aqua.gui,
        \ s:purple.gui,
        \ s:cyan.gui,
        \ s:white.gui,
        \ s:darkgrey.gui,
        \ s:pink.gui,
        \ s:br_green.gui,
        \ s:br_yellow.gui,
        \ s:br_blue.gui,
        \ s:br_purple.gui,
        \ s:br_cyan.gui,
        \ s:br_white.gui]
endif

" Match the VS Code / terminal color palette
highlight Normal guibg=#151330 guifg=#ffffff
highlight NonText guibg=#151330 guifg=#151330
highlight LineNr guibg=#151330 guifg=#4d6c80
highlight CursorLineNr guibg=#151330 guifg=#61a6d1
highlight CursorLine guibg=#1c1a37
highlight Cursor guibg=#ffffff guifg=#151330
highlight Visual guibg=#1679b6
highlight Search guibg=#00a0e4 guifg=#000000
highlight IncSearch guibg=#FFD945 guifg=#000000
highlight MatchParen guibg=#1679b6 guifg=#ffffff gui=bold
highlight Comment guifg=#5c6370 gui=italic
highlight String guifg=#FFD945
highlight Constant guifg=#E373CE
highlight Number guifg=#E373CE
highlight Statement guifg=#FF3F4F
highlight Keyword guifg=#FF3F4F
highlight Function guifg=#00f968
highlight Identifier guifg=#00a0e4
highlight Type guifg=#19D1E5
highlight Special guifg=#19D1E5
highlight PreProc guifg=#19D1E5

" Groups some syntax files define directly instead of linking to the above
highlight Boolean guifg=#E373CE
highlight Float guifg=#E373CE
highlight Character guifg=#E373CE
highlight Conditional guifg=#FF3F4F
highlight Repeat guifg=#FF3F4F
highlight Label guifg=#FF3F4F
highlight Operator guifg=#FF3F4F
highlight Include guifg=#19D1E5
highlight Define guifg=#19D1E5
highlight Macro guifg=#19D1E5
highlight PreCondit guifg=#19D1E5
highlight StorageClass guifg=#19D1E5
highlight Structure guifg=#19D1E5
highlight Typedef guifg=#19D1E5
highlight Tag guifg=#19D1E5
highlight Delimiter guifg=#ffffff
highlight SpecialChar guifg=#19D1E5
highlight SpecialComment guifg=#5c6370 gui=italic,bold
highlight Debug guifg=#19D1E5
highlight Underlined guifg=#00a0e4 gui=underline
highlight Ignore guifg=#151330
highlight Error guifg=#ffffff guibg=#e34e1c
highlight ErrorMsg guifg=#ffffff guibg=#e34e1c
highlight WarningMsg guifg=#e69533
highlight Todo guifg=#151330 guibg=#FFD945 gui=bold
highlight ModeMsg guifg=#00f968
highlight MoreMsg guifg=#00f968
highlight Question guifg=#00f968

" Chrome: status line, tabs, popup menu, folds, splits
highlight StatusLine guibg=#151330 guifg=#9fb6c6 gui=bold
highlight StatusLineNC guibg=#151330 guifg=#4d6c80
highlight VertSplit guifg=#262441 guibg=#151330
highlight Pmenu guibg=#1c1a37 guifg=#ffffff
highlight PmenuSel guibg=#0c3f5f guifg=#ffffff
highlight PmenuSbar guibg=#1c1a37
highlight PmenuThumb guibg=#4d6c80
highlight TabLine guibg=#151330 guifg=#9fb6c6
highlight TabLineSel guibg=#1679b6 guifg=#ffffff
highlight TabLineFill guibg=#151330
highlight Folded guibg=#1c1a37 guifg=#4d6c80
highlight FoldColumn guibg=#151330 guifg=#4d6c80
highlight SignColumn guibg=#151330
highlight ColorColumn guibg=#1c1a37
highlight WildMenu guibg=#1679b6 guifg=#ffffff
highlight Title guifg=#00a0e4 gui=bold
highlight Conceal guibg=#151330 guifg=#4d6c80
highlight QuickFixLine guibg=#1c1a37
highlight EndOfBuffer guifg=#151330 guibg=#151330
highlight Directory guifg=#00a0e4

" Spelling
highlight SpellBad gui=undercurl guisp=#e34e1c
highlight SpellCap gui=undercurl guisp=#00a0e4
highlight SpellRare gui=undercurl guisp=#E373CE
highlight SpellLocal gui=undercurl guisp=#19D1E5

" Diff
highlight DiffAdd guibg=#151330 guifg=#8ce99a
highlight DiffDelete guibg=#151330 guifg=#e34e1c
highlight DiffChange guibg=#151330 guifg=#ffc180
highlight DiffText guibg=#1c1a37 guifg=#ffc180 gui=bold

" Statusline mode pills and segments
highlight StlNormal guibg=#00a0e4 guifg=#0e0c29 gui=bold
highlight StlInsert guibg=#00f968 guifg=#0e0c29 gui=bold
highlight StlVisual guibg=#E373CE guifg=#0e0c29 gui=bold
highlight StlReplace guibg=#FF3F4F guifg=#0e0c29 gui=bold
highlight StlCommand guibg=#9d92f2 guifg=#0e0c29 gui=bold
highlight StlFile guibg=#1c1a37 guifg=#ffffff gui=bold
highlight StlFlags guibg=#1c1a37 guifg=#FFD945 gui=bold
highlight StlMeta guibg=#1c1a37 guifg=#9fb6c6

" Subtle whitespace markers and split lines
highlight SpecialKey guifg=#3a3858
highlight Whitespace guifg=#3a3858
highlight NonText guibg=#151330 guifg=#3a3858
highlight! link WinSeparator VertSplit
highlight! link MsgArea StlNormal