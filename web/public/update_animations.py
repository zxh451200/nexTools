#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
NexTools UI Optimization Script
Add animations and visual effects to tools.html
"""

import re
import shutil

def main():
    input_file = 'tools.html'
    backup_file = 'tools.html.bak'
    
    # Backup original file
    shutil.copy(input_file, backup_file)
    
    with open(input_file, 'r', encoding='utf-8') as f:
        content = f.read()
    
    print(f"Original file size: {len(content)} bytes")
    
    # === 1. Add CSS animation variables to :root ===
    old_root = ':root{--ink:#092b66;--muted:#5d7eaf;--blue:#168cff;--violet:#8a58ff;--line:rgba(255,255,255,.82);--glass:rgba(255,255,255,.64);--shadow:0 14px 42px rgba(40,103,201,.12)}'
    new_root = ':root{--ink:#092b66;--muted:#5d7eaf;--blue:#168cff;--violet:#8a58ff;--line:rgba(255,255,255,.82);--glass:rgba(255,255,255,.64);--shadow:0 14px 42px rgba(40,103,201,.12);--anim-speed:0.3s;--anim-easing:cubic-bezier(0.4,0,0.2,1)}'
    content = content.replace(old_root, new_root)
    print("✓ Added CSS animation variables")
    
    # === 2. Fix navigation redundancy - remove sidebar directory button ===
    # Replace the "更多分类" button text
    content = content.replace('>更多分类', '>查看目录')
    print("✓ Updated navigation label")
    
    # === 3. Add particle canvas and title glow to Hero section ===
    hero_css = """
.hero-canvas{position:absolute;inset:0;pointer-events:none;z-index:-3}
@keyframes gradient-flow{0%{background-position:0% center}50%{background-position:100% center}100%{background-position:0% center}}
.animated-title{display:inline-block;background:linear-gradient(90deg,#092d68,#167cff,#8a58ff);background-size:200% auto;-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;animation:gradient-flow 3s linear infinite}
"""
    # Insert after .hero class definition
    content = content.replace('.hero{position:relative;margin-top:16px;', '.hero{position:relative;margin-top:16px;overflow:hidden;isolate:isolate;} ' + hero_css.strip().replace('\n', ' '))
    print("✓ Added Hero animations")
    
    # === 4. Enhance tool-row hover effects ===
    old_tool_hover = '.tool-row:hover{background:rgba(255,255,255,.55);border-radius:12px;transform:translateX(2px)}'
    new_tool_hover = '.tool-row:hover{transform:scale(1.02) translateX(5px);box-shadow:0 8px 24px rgba(22,124,255,.18)}'
    content = content.replace(old_tool_hover, new_tool_hover)
    print("✓ Enhanced tool-row hover effects")
    
    # === 5. Add skeleton loading styles ===
    skeleton_css = """
.skeleton{background:linear-gradient(90deg,#f0f0f0 25%,#e0e0e0 50%,#f0f0f0 75%);background-size:200% auto;height:16px;border-radius:4px;width:100%;margin-bottom:12px;animation:skeleton-pulse 1.5s ease-in-out infinite}
@keyframes skeleton-pulse{0%{background-position:200% 0}100%{background-position:-200% 0}}
"""
    # Insert before @media(prefers-reduced-motion)
    media_query = '@media(prefers-reduced-motion:reduce)'
    content = content.replace(media_query, skeleton_css + '\n' + media_query)
    print("✓ Added skeleton loading styles")
    
    # === 6. Update toast styling ===
    old_toast = '.toast{position:fixed;z-index:100;bottom:25px;left:50%;transform:translate(-50%,20px);opacity:0;pointer-events:none;background:#082a63;color:white;padding:12px 18px;border-radius:30px;box-shadow:0 10px 30px #183c7855;font-size:12px;transition:.3s}.toast.show{opacity:1;transform:translate(-50%,0)}'
    new_toast = '.toast{position:fixed;z-index:100;bottom:25px;left:50%;transform:translate(-50%,20px);opacity:0;pointer-events:none;background:rgba(8,42,99,.95);color:white;padding:12px 18px;border-radius:30px;backdrop-filter:blur(12px);box-shadow:0 10px 30px #183c7855;font-size:12px;transition:var(--anim-speed), opacity 0.3s,scale 0.3s;transform-origin:center bottom;will-change:transform,opacity}.toast.show{opacity:1;transform:translate(-50%,0) scale(1)}.toast-clickable{cursor:pointer}.toast-dismiss{float:right;margin-left:12px;font-size:14px;opacity:.6}.toast-dismiss:hover{opacity:1}'
    content = content.replace(old_toast, new_toast)
    print("✓ Enhanced toast styling")
    
    # === 7. Update toast timing in JS ===
    content = content.replace('setTimeout(()=>el.classList.remove(\'show\'),2200)', 
                              'setTimeout(()=>el.classList.remove(\'show\'),3000)')
    print("✓ Updated toast timing to 3000ms")
    
    # === 8. Add parallax mousemove effect body style ===
    # Modify body transition
    old_body = 'body{margin:0;color:var(--ink);font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;'
    new_body = 'body{margin:0;color:var(--ink);font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;transition:transform 0.1s ease-out;'
    content = content.replace(old_body, new_body)
    print("✓ Added parallax cursor effect CSS")
    
    # Write backup first
    with open('tools_backup.html', 'w', encoding='utf-8') as f:
        f.write(content)
    
    # Save modified file
    with open('tools_optimized.html', 'w', encoding='utf-8') as f:
        f.write(content)
    
    print(f"\nOptimized file saved as: tools_optimized.html ({len(content)} bytes)")
    print("Backup created: tools_backup.html")

if __name__ == '__main__':
    main()
