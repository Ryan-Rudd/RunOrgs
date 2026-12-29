"""Offline bridge tests. Run python3 -B desktop/linux/image/test_guest.py."""
import os
from copy import deepcopy
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

os.environ.setdefault('XDG_RUNTIME_DIR', tempfile.gettempdir())
import bridge
import browser
import interact


class GuestInput(unittest.TestCase):
    def test_validates_complete_batch_before_input(self):
        with patch.object(bridge, 'run') as send:
            for event in (
                {'type':'click', 'x':1280, 'y':5},
                {'type':'drag', 'x':3, 'y':5, 'toX':800, 'toY':800},
                {'type':'scroll', 'x':10, 'y':11, 'delta':float('nan')},
                {'type':'click', 'x':0, 'y':0, 'button':10},
                {'type':'key', 'key':'Return key Escape'},
                {'type':'text', 'text':'first\nsecond'},
                {'type':'text', 'text':'a'*513},
            ):
                with self.assertRaises(bridge.Invalid):
                    bridge.input_events([{'type':'key','key':'Enter'}, event])
                send.assert_not_called()

    def test_text_stays_off_command_line(self):
        with patch.object(bridge, 'run') as send:
            sample = 'synthetic test input'
            bridge.input_events([{'type':'text', 'text':sample}])
            self.assertNotIn(sample, ' '.join(send.call_args.args))
            self.assertEqual(send.call_args.kwargs['text'], sample)
            self.assertEqual(send.call_args.args[-2:], ('--file','-'))

    def test_keyboard_and_drag(self):
        key, _ = bridge.decode_input({'type':'key', 'key':'l', 'ctrl':True})
        self.assertEqual(key[-1], 'ctrl+l')
        drag, _ = bridge.decode_input({'type':'drag', 'x':13, 'y':12, 'toX':120, 'toY':80})
        self.assertLess(drag.index('mousedown'), drag.index('mouseup'))

    def test_editor_uses_exclusive_names_and_ignores_untrusted_path(self):
        with tempfile.TemporaryDirectory() as base, patch.object(Path, 'home', return_value=Path(base)), \
                patch.object(bridge, 'launch') as launch, patch.object(bridge, 'focus', return_value=True):
            docs = Path(base) / 'Documents'
            docs.mkdir()
            req = {'app':'editor', 'text':'A sample assignment.', 'filename':'../hidden'}
            first = bridge.open_app(req)['filename']
            second = bridge.open_app(req)['filename']
            self.assertNotEqual(first, second)
            self.assertEqual((docs/first).read_text(), req['text'])
            launch.assert_called_with('mousepad', str(docs/second))

    def test_calculator_sends_only_decimal_arithmetic(self):
        with patch.object(bridge, 'focus', return_value=True), patch.object(bridge, 'run') as send:
            for expr in ('23*4;5', '100+1+2', 'Alt+x', '3\n'):
                self.assertFalse(bridge.open_app({'app':'calculator', 'expression':expr})['entered'])
                send.assert_not_called()
            self.assertTrue(bridge.open_app({'app':'calculator','expression':'21.5*3'})['entered'])
            self.assertEqual(send.call_args.args[-7:], ('2','1','period','5','asterisk','3','Return'))


class BrowserBoundary(unittest.TestCase):
    def test_private_profile_has_no_automation(self):
        for private in (True, False):
            with tempfile.TemporaryDirectory() as path, patch.object(browser, 'fixture_enabled', False):
                profile = Path(path)
                browser.configure(profile, private)
                prefs = (profile / 'user.js').read_text()
                self.assertIn('"signon.rememberSignons", false', prefs)
                self.assertIn('"network.proxy.allow_hijacking_localhost", true', prefs)
                self.assertIn('"network.proxy.failover_direct", false', prefs)
                self.assertEqual('"marionette.port"' in prefs, not private)
                if private:
                    self.assertIn('"marionette.enabled", false', prefs)

    def test_owner_mode_rejects_public_inspection_and_test_site(self):
        with tempfile.TemporaryDirectory() as path, patch.object(browser, 'runtime', Path(path)), \
                patch.object(browser, 'fixture_enabled', False):
            guest = browser.Browser()
            guest.lock.touch()
            for request in ({'op':'read'}, {'op':'browse','url':'https://example.org/'},
                            {'op':'show','url':browser.fixture_address}):
                with self.assertRaises(ValueError):
                    guest.handle(request)

    def test_navigation_rejects_non_https_and_credential_urls(self):
        for url in ('file:///etc/passwd', 'about:config', 'http://example.org/',
                    'https://example.org/?secret=value', 'https://u:p@example.org/'):
            self.assertFalse(browser.valid_url(url))
        self.assertTrue(browser.valid_url('https://example.org/plan#milestones'))

    def test_connected_origin_requires_initial_owner_use_and_cannot_change(self):
        with tempfile.TemporaryDirectory() as home, patch.object(Path, 'home', return_value=Path(home)):
            url = 'https://studio.example/team'
            with self.assertRaises(FileNotFoundError):
                browser.dedicated_profile(url, False)
            profile = browser.dedicated_profile(url, True)
            self.assertEqual(profile, Path(home)/'.runorgs-website')
            profile.mkdir()
            self.assertEqual(browser.dedicated_profile(url, False), profile)
            for connect in (True, False):
                with self.assertRaises(ValueError):
                    browser.dedicated_profile('https://other.example/team', connect)

    def test_connected_reader_rejects_ambiguous_or_sensitive_addresses(self):
        for url in ('https://example.org/#details','http://example.org/list',
                    'https://example.org/users?x','https://example.org/sign-in',
                    'https://guest:@example.org/','https://127.0.0.1/admin',
                    'https://example.org/../delete','https://example.org/%74oken'):
            with self.assertRaises(ValueError):
                browser.website_origin(url)

    def test_connected_reader_drops_private_or_oversized_content(self):
        url = 'https://studio.example/'
        for text in ('','password: example','1234 1234 1234 1234','Access token abc','x'*42001):
            self.assertEqual(browser.account_result(url, 'Title', text), {'sensitive':True})
        self.assertEqual(browser.account_result(url, 'Title', 'Office opens at 9 AM.'),
                         {'url':url,'title':'Title','text':'Office opens at 9 AM.','links':[]})

    def test_connected_reader_is_single_use(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(browser, 'runtime', Path(directory)), \
                patch.object(browser, 'firefox_pids', return_value=[]), patch.object(browser, 'close_browsers'), \
                patch.object(browser, 'dedicated_profile', return_value=Path(directory)), \
                patch.object(browser, 'one_page', return_value={'sensitive':True}) as read:
            guest = browser.Browser()
            for _ in range(2):
                self.assertTrue(guest.handle({'op':'accountRead','url':'https://studio.example/'})['sensitive'])
            self.assertEqual(read.call_count, 1)
            for op in ('browse','read','show','connect'):
                with self.assertRaises(ValueError):
                    guest.handle({'op':op,'url':'https://studio.example/'})

    def test_owner_reconnect_restores_interactive_prefs_only(self):
        with tempfile.TemporaryDirectory() as base:
            profile = Path(base)
            for private in [True, False, True]:
                browser.configure(profile, private, account=not private)
                prefs = (profile / 'user.js').read_text()
                for key in ['javascript.enabled','dom.serviceWorkers.enabled']:
                    self.assertIn('"'+key+'", '+str(private).lower(),prefs)
                for kind in ['image','script','subdocument','stylesheet','font','media']:
                    self.assertIn('"permissions.default.'+kind+'", '+('1' if private else '2'),prefs)
                self.assertIn('"network.http.redirection-limit", '+('20' if private else '0'),prefs)
                self.assertIn('"signon.rememberSignons", false',prefs)
                self.assertIn('"network.prefetch-next", false',prefs)


class InteractiveWebsite(unittest.TestCase):
    url = 'https://studio.example/workspace'

    def test_explicit_separate_sign_in_required(self):
        with tempfile.TemporaryDirectory() as home, patch.object(Path, 'home', return_value=Path(home)):
            reader = browser.dedicated_profile(self.url, True)
            reader.mkdir()
            with self.assertRaises(FileNotFoundError):
                browser.dedicated_profile(self.url, False, True)
            site = browser.dedicated_profile(self.url, True, True)
            self.assertNotEqual(reader, site)
            browser.configure(site, False)
            prefs = (site/'user.js').read_text()
            for line in ('"javascript.enabled", true', '"dom.serviceWorkers.enabled", false',
                         '"permissions.default.subdocument", 2', '"network.http.redirection-limit", 0',
                         '"signon.rememberSignons", false'):
                self.assertIn(line, prefs)
            self.assertEqual(browser.dedicated_profile(self.url, False, True), site)
            self.assertEqual(browser.dedicated_profile(self.url, False), reader)
            with self.assertRaises(ValueError):
                browser.dedicated_profile('https://other.example/workspace', True, True)

    def setUp(self):
        self.site = object.__new__(interact.Interactive)
        self.site.driver = Mock()
        self.site.origin = self.site.local = 'https://studio.example'
        self.site.current = self.site.token = None
        self.page = {
            'url':self.url, 'title':'Studio', 'text':'New draft',
            'controls':[
                {'kind':'button','label':'New draft','dest':'','node':{interact.ELEMENT:'elem-1'}},
                {'kind':'text','label':'Title','dest':'','node':{interact.ELEMENT:'elem-2'},
                 'value':'Current draft', 'context':['id','name','text',None,None,20]},
                {'kind':'link','label':'Download','dest':'/export','node':{interact.ELEMENT:'elem-3'}},
            ]
        }

    def test_never_expose_webdriver_references_or_existing_form_text(self):
        with patch.object(self.site, 'read', return_value=self.page):
            result = self.site.observe()
            self.assertEqual(result['controls'], [
                {'id':'c1','label':'New draft','kind':'button'},
                {'id':'c2','label':'Title','kind':'text','filled':True},
            ])
            for value in ('Current draft','elem-1', 'Download'):
                self.assertNotIn(value, str(result))

    def test_body_email_is_removed_before_clipping_and_still_invalidates_review(self):
        first = {**self.page,'text':'Page\nOffice: staff@example.org'}
        other = {**self.page,'text':'Page\nOffice: editor@example.org'}
        self.site.driver.send.side_effect = [
            {'value':v} for row in (first,other) for v in (self.url,row,self.url)]
        one = self.site.observe()
        two = self.site.observe()
        self.assertEqual(one['text'],'Page\nOffice: [email omitted]')
        self.assertEqual(one['text'],two['text'])
        self.assertNotEqual(one['snapshot'],two['snapshot'])

    def test_challenge_and_navigation_guard(self):
        for result in ({'sensitive':True}, {**self.page,'text':'Verification code'},
                       {**self.page, 'url':'https://unapproved.example/'}):
            self.site.driver.send.side_effect = [
                {'value':self.url},{'value':result},{'value':self.url}]
            self.assertEqual(self.site.observe(), {'sensitive':True})
        for address in ('https://studio.example.other.example/', self.url+'?key=pin'):
            self.site.driver.send.side_effect = [{'value':address}]
            self.assertIsNone(self.site.read())

    def test_stale_element_or_context_invalidates_entire_approval(self):
        for change in ({'node':{interact.ELEMENT:'new'}},{'label':'Publish'}, {'dest':'/archive'}):
            altered = deepcopy(self.page)
            altered['controls'][0].update(change)
            with patch.object(self.site, 'read', side_effect=[self.page,altered]):
                view = self.site.observe()
                with self.assertRaises(ValueError):
                    self.site.act({'snapshot':view['snapshot'],'controlId':'c1'})
                self.site.driver.send.assert_not_called()
                self.assertIsNone(self.site.current)

    def test_reject_key_sequences_and_sensitive_values(self):
        with patch.object(self.site, 'read',return_value=self.page):
            view = self.site.observe()
            for text in ('','Line\nSubmit','Password: example','\ue007','hello@example.org','1'*21):
                with self.assertRaises(ValueError):
                    self.site.act({'snapshot':view['snapshot'],'controlId':'c2','text':text})
        self.site.driver.send.assert_not_called()

    def test_new_token_is_not_evidence_of_a_button_effect(self):
        with patch.object(self.site,'read',return_value=self.page), patch.object(interact.time,'sleep'):
            first = self.site.observe()
            result = self.site.act({'snapshot':first['snapshot'],'controlId':'c1','automatic':True})
            self.assertNotEqual(first['snapshot'],result['snapshot'])
            self.assertTrue(result['unchanged'])
            self.site.driver.send.assert_called_once_with('ElementClick',{'id':'elem-1'})

    def test_navigation_uses_the_observed_same_site_href_and_confirms_it(self):
        self.site.local = self.site.origin
        self.page['controls'][2].update({'label':'Our story','dest':'/story','context':[None]*8})
        target = self.site.origin+'/story'
        for landed in [target,self.url]:
            with patch.object(self.site,'read',side_effect=[self.page,self.page,
                    {**self.page,'url':landed}]), patch.object(self.site,'wait_for_page'):
                first = self.site.observe()
                request = {'snapshot':first['snapshot'],'controlId':'c3','automatic':True}
                if landed == target:
                    self.assertTrue(self.site.act(request)['openedPath'])
                else:
                    with self.assertRaises(ValueError):
                        self.site.act(request)
                self.site.driver.send.assert_called_once_with('Navigate',{'url':target})
                self.site.driver.send.reset_mock()

    def test_same_observation_can_edit_existing_field_once(self):
        cleared = deepcopy(self.page)
        cleared['controls'][1]['value'] = ''
        updated = deepcopy(self.page)
        updated['controls'][1]['value'] = 'New title'
        with patch.object(self.site, 'read', side_effect=[
                deepcopy(self.page), deepcopy(self.page), self.page, cleared, updated]), \
                patch.object(interact.time,'sleep'):
            first = self.site.observe()
            self.assertEqual(first, self.site.observe())
            request = {'snapshot':first['snapshot'],'controlId':'c2','text':'New title'}
            result = self.site.act(request)
            self.assertNotEqual(result['snapshot'], first['snapshot'])
            self.assertEqual(result['form'], first['form'])
            with self.assertRaises(ValueError):
                self.site.act(request)
            self.assertEqual([c.args[0] for c in self.site.driver.send.call_args_list],
                             ['ElementClear','ElementSendKeys'])

    def test_batch_only_survives_expected_edit_on_identical_form(self):
        self.page['controls'][1]['value'] = ''
        for change in ('document','sibling','context','truncated'):
            edited = deepcopy(self.page)
            edited['controls'][1]['value'] = 'Draft'
            if change == 'document':
                edited['documentNode'] = {interact.ELEMENT:'replacement'}
            elif change == 'sibling':
                edited['controls'][0]['label'] = 'Different label'
            elif change == 'context':
                edited['controls'][1]['context'][0] = 'other'
            else:
                edited['controls'][1]['value'] = 'Dra'
            with patch.object(self.site, 'read', side_effect=[
                    deepcopy(self.page), deepcopy(self.page), edited]), patch.object(interact.time,'sleep'):
                view = self.site.observe()
                request = {'snapshot':view['snapshot'], 'controlId':'c2', 'text':'Draft'}
                if change == 'truncated':
                    with self.assertRaises(ValueError):
                        self.site.act(request)
                    self.assertIsNone(self.site.current)
                else:
                    self.assertNotEqual(view['form'], self.site.act(request)['form'])


if __name__ == '__main__':
    unittest.main()
