import { unindent } from '@microeinhundert/effect-kit';
import { Array } from 'effect';

import { recordName } from '#src/features/app-update/model/hand-over-stage.ts';

/**
 * What both scripts begin with. A path has to be whole and a number has to be one, and otherwise a script ends before
 * it has looked at anything, with 64, as a command does that is not used rightly. A wait is measured by the clock,
 * since a busy Mac takes longer for each look than the pause between two of them.
 */
const CHECKS = unindent`
  need_path() {
    case "$1" in /*) ;; *) exit 64 ;; esac
  }
  need_number() {
    case "$1" in '' | 0* | *[!0-9]*) exit 64 ;; esac
  }
  now() {
    date +%s
  }
  wait_for_end() {
    began=$(now)
    while kill -0 "$1" 2>/dev/null; do
      [ $(($(now) - began)) -le "$2" ] || return 1
      sleep 0.2
    done
  }
`;

/**
 * Puts a newer app in the place of the one that runs, and the old one back where the new one does not confirm that it
 * works. It is started as the app quits, and goes on by itself. It is told, in this order:
 *
 * 1. the process of the old app, which it waits for;
 * 2. the app, where a person opens it;
 * 3. the newer app that was fetched;
 * 4. where the old app waits meanwhile;
 * 5. the folder of the record of the change (`model/hand-over-stage.ts`);
 * 6. the program that opens an app;
 * 7. how many seconds the old app may take to end;
 * 8. how many seconds the new one may take to confirm;
 * 9. how many seconds no process of the app may be seen before it counts as ended, once one of the new app was.
 *
 * It moves nothing but the two apps, among the three places it is told, each time only where nothing lies in the way:
 * `mv` would move an app into a folder that is there. It removes nothing at all, which is left to the app that runs in
 * the end. A record is claimed by renaming it, which succeeds for one process alone: a change that an app has taken
 * back is not begun, and one it has confirmed is not undone (`tooling/models/HandOver.tla`).
 *
 * Whether the new app runs is read off the processes of the Mac, by the path each was started with, and never off what
 * `open` answers: that is 0 for one that crashed too. The Mac may take its time to start one, so the new app counts as
 * ended only after a process of it was seen, and only one that no old app was in the way of: an app that is opened
 * while another one runs goes at once, and the old one has the new one opened again as it gives way. A new app that
 * crashes between two looks is thus waited for until its time is up. To count it as ended sooner would refuse one that
 * works and that the Mac is slow to start (`HandOverImpatient.cfg`).
 *
 * Where the system refuses a move, the record says so, and the old app is opened wherever it lies then: that one tells
 * the person, and goes back into its place by itself.
 */
export const HAND_OVER_SCRIPT = Array.join(
  [
    CHECKS,
    unindent`
      need_app() {
        need_path "$1"
        case "$1" in *.app) ;; *) exit 64 ;; esac
      }

      [ "$#" -eq 9 ] || exit 64
      need_number "$1"
      need_app "$2"
      need_app "$3"
      need_app "$4"
      need_path "$5"
      need_path "$6"
      need_number "$7"
      need_number "$8"
      need_number "$9"
      old=$1 bundle=$2 staged=$3 aside=$4 record=$5 opener=$6
      quitting=$7 confirming=$8 ended=$9

      is_there() {
        [ -e "$1" ] || [ -L "$1" ]
      }

      move() {
        is_there "$1" && ! is_there "$2" && mv "$1" "$2"
      }

      claim() {
        mv -f "$record/$1" "$record/$2" 2>/dev/null
      }

      started_from() {
        ps -axww -o pid=,args= | app="$1/" awk '
          { pid = $1; sub(/^ *[0-9]+ /, "") }
          index($0, ENVIRON["app"]) == 1 { print pid }
        '
      }

      running() {
        started_from "$bundle"
        started_from "$aside"
      }

      end_running() {
        rounds=0
        while [ "$rounds" -lt 25 ]; do
          pids=$(running)
          [ -n "$pids" ] || return 0
          case "$rounds" in
            0) kill -TERM $pids 2>/dev/null ;;
            15) kill -KILL $pids 2>/dev/null ;;
          esac
          sleep 0.2
          rounds=$((rounds + 1))
        done
      }

      open_app() {
        if is_there "$bundle"; then set -- "$bundle"; else set -- "$aside"; fi
        "$opener" -n "$1" </dev/null >/dev/null 2>&1
      }

      old_running() {
        started_from "$bundle" | grep -xF "$others"
        started_from "$aside"
      }

      has_confirmed() {
        opened=$(now)
        seen=
        while [ -e "$record/${recordName('trial')}" ]; do
          at=$(now)
          [ $((at - opened)) -le "$confirming" ] || return 1
          if [ -n "$(old_running)" ]; then
            seen=
          elif [ -n "$(running)" ]; then
            seen=$at
          elif [ -n "$seen" ] && [ $((at - seen)) -gt "$ended" ]; then
            return 1
          fi
          sleep 0.2
        done
      }

      wait_for_end "$old" "$quitting" || exit 0
      claim ${recordName('awaited')} ${recordName('changing')} || exit 0

      if ! move "$bundle" "$aside" || ! move "$staged" "$bundle"; then
        move "$aside" "$bundle"
        claim ${recordName('changing')} ${recordName('unmoved')}
        open_app
        exit 0
      fi

      claim ${recordName('changing')} ${recordName('trial')}
      others=$(running)
      open_app
      has_confirmed && exit 0
      claim ${recordName('trial')} ${recordName('returning')} || exit 0

      end_running
      mkdir -p "\${staged%/*}"
      move "$bundle" "$staged"
      move "$aside" "$bundle"
      end_running
      is_there "$aside" || claim ${recordName('returning')} ${recordName('refused')}
      open_app
    `,
  ],
  '\n',
);

/**
 * Opens an app once the one that runs has ended, for an app that gives way to the one in its place, or has moved. It is
 * told the process to wait for, the app, the program that opens it, how many seconds the process may take to end, and
 * after those the words the app is to start with, which may be none.
 */
export const REOPEN_SCRIPT = Array.join(
  [
    CHECKS,
    unindent`
      [ "$#" -ge 4 ] || exit 64
      need_number "$1"
      need_path "$2"
      need_path "$3"
      need_number "$4"
      wait_for_end "$1" "$4" || exit
      app=$2
      opener=$3
      shift 4
      [ "$#" -eq 0 ] || set -- --args "$@"
      "$opener" -n "$app" "$@" </dev/null >/dev/null 2>&1
    `,
  ],
  '\n',
);
