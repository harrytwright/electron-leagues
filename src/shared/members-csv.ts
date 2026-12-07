import { toIsoDate } from './iso-date'
import { ageOn, formatMemberNumber, guardianContactText, isUnder18, type Member } from './members'

/** Excel reads a file as UTF-8 only when it starts with a byte order mark. */
const BOM = '﻿'

/** A cell a spreadsheet would run as a formula is written as text instead. */
function csvCell(value: string): string {
  const text = /^[=+\-@]/.test(value) ? `'${value}` : value
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export interface MembersCsvOptions {
  nextId: number
  /** Decides who is a junior for contact details, whatever the age cut-off. */
  today: Date
  /** The day the age columns are worked out on, such as the start of the season. */
  ageCutOff: Date
  /** Every member on file, so a linked guardian's contact can be looked up; defaults to the rows. */
  members?: readonly Member[]
  /** A marketing-only export only uses a linked guardian's contact when they have opted in. */
  marketingOnly?: boolean
}

interface CsvColumn {
  header: string
  cell: (member: Member) => string
}

/**
 * New columns go on the end, so a mail merge or import built on an earlier export
 * still finds every column where it was.
 */
function memberColumns(rows: readonly Member[], options: MembersCsvOptions): readonly CsvColumn[] {
  const everyone = options.members ?? rows
  const junior = (member: Member): boolean => isUnder18(member, options.today)
  const cutOff = toIsoDate(options.ageCutOff)
  return [
    { header: 'Number', cell: (member) => formatMemberNumber(member.id, options.nextId) },
    { header: 'First name', cell: (member) => member.firstName },
    { header: 'Last name', cell: (member) => member.lastName },
    { header: 'Date of birth', cell: (member) => member.dob ?? '' },
    { header: 'Gender', cell: (member) => member.gender ?? '' },
    { header: 'Email', cell: (member) => (junior(member) ? '' : (member.email ?? '')) },
    { header: 'Phone', cell: (member) => (junior(member) ? '' : (member.phone ?? '')) },
    {
      header: 'Guardian contact',
      cell: (member) =>
        junior(member)
          ? (guardianContactText(member, everyone, { marketingOnly: options.marketingOnly }) ?? '')
          : ''
    },
    { header: 'MBD IDs', cell: (member) => member.mbdIds.join('; ') },
    { header: 'Aliases', cell: (member) => member.aliases.join('; ') },
    { header: 'Marketing', cell: (member) => (member.marketing ? 'yes' : 'no') },
    { header: 'Card issued', cell: (member) => member.cardIssued ?? '' },
    { header: 'Notes', cell: (member) => member.notes ?? '' },
    {
      header: `Age on ${cutOff}`,
      cell: (member) => (member.dob ? String(ageOn(member.dob, options.ageCutOff)) : '')
    },
    {
      header: `Under 18 on ${cutOff}`,
      cell: (member) => {
        if (!member.dob) return ''
        return isUnder18(member, options.ageCutOff) ? 'yes' : 'no'
      }
    }
  ]
}

/**
 * One row per member in the order given, as a spreadsheet opens it: a byte order
 * mark so Excel reads UTF-8, CRLF line ends. Under-18s carry their guardian's
 * contact and never their own, even if a record somehow holds one; adults carry
 * only their own, whatever guardian contact is still on file. A member with no
 * date of birth has a blank age rather than passing for an adult.
 */
export function membersCsv(members: readonly Member[], options: MembersCsvOptions): string {
  const columns = memberColumns(members, options)
  const lines = [columns.map((column) => column.header).join(',')]
  for (const member of members) {
    lines.push(columns.map((column) => csvCell(column.cell(member))).join(','))
  }
  return `${BOM}${lines.join('\r\n')}\r\n`
}
