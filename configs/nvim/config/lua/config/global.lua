vim.g.mapleader = ' '
vim.g.maplocalleader = ' '
vim.g.have_nerd_font = true

vim.opt.tabstop = 4
vim.opt.softtabstop = 4
vim.opt.shiftwidth = 4
vim.opt.expandtab = true
vim.opt.smartindent = true
vim.opt.ignorecase = true
vim.opt.smartcase = true
vim.opt.breakindent = true

vim.opt.number = true
vim.opt.relativenumber = true

vim.opt.mouse = 'a'

vim.opt.wrap = false
vim.opt.showmode = true
vim.opt.undofile = true
vim.opt.signcolumn = 'yes'
vim.opt.updatetime = 250
vim.opt.timeoutlen = 300
vim.opt.splitright = true
vim.opt.splitbelow = true
vim.opt.list = true
-- vim.opt.listchars = {tab = ">", trail = ".", nvsp = "↵"}
vim.opt.inccommand = "split"
vim.opt.cursorline = true
vim.opt.scrolloff = 10
vim.opt.confirm = true
vim.opt.termguicolors = true
vim.opt.hlsearch = false
vim.opt.incsearch = true

-- Headless hosts (remote rex sessions) have no clipboard tool, and nvim skips
-- its OSC 52 fallback once 'clipboard' is set, so opt in explicitly. Rex does
-- not answer OSC 52 reads, so paste returns the last copy made here.
local function has_env(name) return (vim.env[name] or "") ~= "" end
if vim.fn.has("mac") == 0 and not (has_env("DISPLAY") or has_env("WAYLAND_DISPLAY")) then
    local osc52 = require("vim.ui.clipboard.osc52")
    local last = {{}, "v"}
    local function copy(reg)
        local send = osc52.copy(reg)
        return function(lines, regtype)
            last = {lines, regtype}
            send(lines)
        end
    end
    local function paste() return last end
    vim.g.clipboard = {
        name = "OSC 52 (copy only)",
        copy = {["+"] = copy("+"), ["*"] = copy("*")},
        paste = {["+"] = paste, ["*"] = paste}
    }
end

vim.schedule(function() vim.opt.clipboard = 'unnamedplus' end)

vim.api.nvim_create_autocmd('TextYankPost', {
    desc = 'Highlight when yanking text',
    group = vim.api.nvim_create_augroup('highlight-yank', {clear = true}),
    callback = function() vim.hl.on_yank() end
})
